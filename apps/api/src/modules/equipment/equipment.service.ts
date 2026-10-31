import { computeStatus } from "../../lib/cert-expiry";
import { BadRequestError, NotFoundError } from "../../lib/errors";
import { rowErrors, sheetRow } from "../../lib/import";
import type { Actor } from "../../lib/session";
import { readUploadedFile, saveUploadedFile, type UploadedFile } from "../../lib/uploads";
import * as auditService from "../audit/audit.service";
import * as projectRepository from "../projects/project.repository";
import * as equipmentRepository from "./equipment.repository";
import type {
  CreateEquipmentInput,
  ImportEquipmentRow,
  UpdateEquipmentInput,
} from "./equipment.schema";

export async function list() {
  const rows = await equipmentRepository.listWithProject();
  return rows.map((r) => ({ ...r, status: computeStatus(r.nextInspectionDate) }));
}

async function assertProjectExists(projectId: number | null | undefined) {
  if (projectId && !(await projectRepository.findById(projectId))) {
    throw new BadRequestError("Invalid projectId");
  }
}

function assertInspectionOrder(last: string | null, next: string) {
  if (last && next < last) {
    throw new BadRequestError("Next inspection can't be before the last inspection");
  }
}

export async function create(actor: Actor, input: CreateEquipmentInput, file?: UploadedFile) {
  await assertProjectExists(input.projectId);
  assertInspectionOrder(input.lastInspectionDate, input.nextInspectionDate);
  const inspectionFileUrl = await saveUploadedFile(file, [
    input.name,
    input.identifier,
    "inspection",
  ]);
  const item = await equipmentRepository.create({ ...input, inspectionFileUrl });
  await auditService.record(actor, {
    action: "equipment.create",
    entityType: "equipment",
    entityId: item.id,
    summary: `Added equipment ${item.name}${item.identifier ? ` (${item.identifier})` : ""}`,
  });
  return item;
}

// New inspection = update the dates (and maybe upload the certificate)
export async function update(
  actor: Actor,
  id: number,
  input: UpdateEquipmentInput,
  file?: UploadedFile
) {
  const existing = await equipmentRepository.findById(id);
  if (!existing) throw new NotFoundError("Equipment not found");
  await assertProjectExists(input.projectId);
  assertInspectionOrder(
    input.lastInspectionDate !== undefined ? input.lastInspectionDate : existing.lastInspectionDate,
    input.nextInspectionDate ?? existing.nextInspectionDate
  );
  const inspectionFileUrl = await saveUploadedFile(file, [
    input.name ?? existing.name,
    input.identifier !== undefined ? input.identifier : existing.identifier,
    "inspection",
  ]);
  const item = (await equipmentRepository.update(id, {
    ...input,
    ...(inspectionFileUrl ? { inspectionFileUrl } : {}),
  }))!;
  await auditService.record(actor, {
    action: "equipment.update",
    entityType: "equipment",
    entityId: id,
    summary:
      item.nextInspectionDate !== existing.nextInspectionDate
        ? `Updated ${item.name}: next inspection ${existing.nextInspectionDate} → ${item.nextInspectionDate}`
        : `Updated equipment ${item.name}`,
  });
  return item;
}

export async function remove(actor: Actor, id: number) {
  const existing = await equipmentRepository.findById(id);
  if (!existing || !(await equipmentRepository.remove(id))) {
    throw new NotFoundError("Equipment not found");
  }
  await auditService.record(actor, {
    action: "equipment.delete",
    entityType: "equipment",
    entityId: id,
    summary: `Deleted equipment ${existing.name}`,
  });
}

export async function getFile(id: number) {
  const item = await equipmentRepository.findById(id);
  const file = item?.inspectionFileUrl ? await readUploadedFile(item.inspectionFileUrl) : null;
  if (!file) throw new NotFoundError("File not found");
  return file;
}

// Import from Excel, site matched by project code
export async function importMany(actor: Actor, rows: ImportEquipmentRow[]) {
  const projectIdByCode = new Map(
    (await projectRepository.listCodes()).map((p) => [p.code.toLowerCase(), p.id])
  );
  const errors: string[] = [];
  const values = rows.map(({ site, ...row }, i) => {
    const projectId = site ? projectIdByCode.get(site.toLowerCase()) : null;
    if (site && !projectId) errors.push(`Row ${sheetRow(i)}: no project with code "${site}"`);
    if (row.lastInspectionDate && row.nextInspectionDate < row.lastInspectionDate) {
      errors.push(`Row ${sheetRow(i)}: next inspection is before the last inspection`);
    }
    return { ...row, projectId: projectId ?? null };
  });
  if (errors.length) throw rowErrors(errors);

  const created = await equipmentRepository.createMany(values);
  await auditService.record(actor, {
    action: "equipment.import",
    entityType: "equipment",
    summary: `Imported ${created.length} equipment / machines from a spreadsheet`,
  });
  return { imported: created.length };
}
