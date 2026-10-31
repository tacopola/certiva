import { computeStatus } from "../../lib/cert-expiry";
import { BadRequestError, NotFoundError } from "../../lib/errors";
import { decryptNric, encryptNric, isMaskedNric, maskNric } from "../../lib/nric";
import { rowErrors, sheetRow } from "../../lib/import";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as employeeRepository from "./employee.repository";
import type { CreateEmployeeInput, EmployeeType, UpdateEmployeeInput } from "./employee.schema";

type ProjectRef = { id: number; code: string; name: string };

type StoredNric = { tenantId: number; nricFinEnc: string | null; nricFinPlaintext: string | null };

// What the API returns: the NRIC/FIN masked, never the ciphertext
function toPublic<T extends StoredNric>({ nricFinEnc, nricFinPlaintext: _plain, ...e }: T) {
  return { ...e, nricFin: nricFinEnc ? maskNric(decryptNric(nricFinEnc, e.tenantId)) : null };
}

// Input NRIC/FIN -> the stored column. undefined = leave as is. The masked value an
// edit form sends back unchanged also means "leave as is"
function nricChange(
  input: string | null | undefined,
  tenantId: number,
  existing?: StoredNric
): { nricFinEnc?: string | null } {
  if (input === undefined) return {};
  if (input === null) return { nricFinEnc: null };
  if (isMaskedNric(input)) {
    const current = existing?.nricFinEnc ? maskNric(decryptNric(existing.nricFinEnc, tenantId)) : null;
    if (input !== current) throw new BadRequestError("Enter the full NRIC/FIN");
    return {};
  }
  return { nricFinEnc: encryptNric(input, tenantId) };
}

// Adds today's statuses and a sorted list of projects
function withStatuses<
  T extends StoredNric & {
    workPassExpiry: string | null;
    passportExpiry: string | null;
    projectLinks: { project: ProjectRef }[];
  },
>({ projectLinks, ...e }: T) {
  return {
    ...toPublic(e),
    projects: projectLinks.map((l) => l.project).sort((a, b) => a.code.localeCompare(b.code)),
    workPassStatus: e.workPassExpiry ? computeStatus(e.workPassExpiry) : null,
    passportStatus: e.passportExpiry ? computeStatus(e.passportExpiry) : null,
  };
}

export async function list(filter: { type?: EmployeeType }) {
  return (await employeeRepository.list(filter)).map(withStatuses);
}

export async function getById(id: number) {
  const employee = await employeeRepository.findWithProjects(id);
  if (!employee) throw new NotFoundError("Employee not found");
  return withStatuses(employee);
}

function assertValid(values: {
  workPassType?: string | null;
  workPassExpiry?: string | null;
  passportIssueDate?: string | null;
  passportExpiry?: string | null;
}) {
  if (
    values.passportIssueDate &&
    values.passportExpiry &&
    values.passportIssueDate > values.passportExpiry
  ) {
    throw new BadRequestError("Passport issue date must be before its expiry");
  }
  if (values.workPassType === "local" && values.workPassExpiry) {
    throw new BadRequestError("Local (citizen / PR) employees have no work pass expiry");
  }
  if (values.workPassExpiry && !values.workPassType) {
    throw new BadRequestError("Choose the work pass type for this expiry date");
  }
}

// Locals only keep their NRIC, no pass details
function withoutLocalPassDetails<T extends { workPassType?: string | null }>(input: T): T {
  return input.workPassType === "local"
    ? { ...input, workPassNumber: null, workPassExpiry: null, finExpiry: null }
    : input;
}

export async function create(actor: Actor, rawInput: CreateEmployeeInput, tenantId: number) {
  const { nricFin, ...input } = withoutLocalPassDetails(rawInput);
  assertValid(input);
  const employee = await employeeRepository.create({ ...input, ...nricChange(nricFin, tenantId) });
  await auditService.record(actor, {
    action: "employee.create",
    entityType: "employee",
    entityId: employee.id,
    summary: `Added employee ${employee.name}`,
  });
  return toPublic(employee);
}

export async function update(actor: Actor, id: number, rawInput: UpdateEmployeeInput) {
  const { nricFin, ...input } = withoutLocalPassDetails(rawInput);
  const existing = await employeeRepository.findById(id);
  if (!existing) throw new NotFoundError("Employee not found");
  assertValid({ ...existing, ...input });
  const employee = (await employeeRepository.update(id, {
    ...input,
    ...nricChange(nricFin, existing.tenantId, existing),
  }))!;
  await auditService.record(actor, {
    action: "employee.update",
    entityType: "employee",
    entityId: id,
    summary:
      input.workPassExpiry !== undefined && input.workPassExpiry !== existing.workPassExpiry
        ? `Updated ${employee.name}: work pass expiry ${existing.workPassExpiry ?? "—"} → ${employee.workPassExpiry ?? "—"}`
        : `Updated employee ${employee.name}`,
  });
  return toPublic(employee);
}

// The full NRIC/FIN, for the one person who asked. Every reveal is in the audit log
export async function revealNric(actor: Actor, id: number) {
  const existing = await employeeRepository.findById(id);
  if (!existing) throw new NotFoundError("Employee not found");
  const nricFin = existing.nricFinEnc ? decryptNric(existing.nricFinEnc, existing.tenantId) : null;
  await auditService.record(actor, {
    action: "employee.nric_revealed",
    entityType: "employee",
    entityId: id,
    summary: `Viewed the full NRIC/FIN of ${existing.name}`,
  });
  return { nricFin };
}

// Also deletes their certificate records
export async function remove(actor: Actor, id: number) {
  const existing = await employeeRepository.findById(id);
  if (!existing || !(await employeeRepository.remove(id))) {
    throw new NotFoundError("Employee not found");
  }
  await auditService.record(actor, {
    action: "employee.delete",
    entityType: "employee",
    entityId: id,
    summary: `Deleted employee ${existing.name} and their certificate records`,
  });
}

// Import from Excel. Names must be unique so certificates can match them
export async function importMany(actor: Actor, rows: CreateEmployeeInput[], tenantId: number) {
  const taken = new Set((await employeeRepository.list()).map((e) => e.name.trim().toLowerCase()));
  const errors: string[] = [];
  rows.forEach((row, i) => {
    const key = row.name.toLowerCase();
    if (taken.has(key))
      errors.push(`Row ${sheetRow(i)}: an employee named "${row.name}" already exists`);
    taken.add(key);
    if (row.workPassExpiry && !row.workPassType) {
      errors.push(`Row ${sheetRow(i)}: work pass expiry given without a pass type`);
    }
    if (row.nricFin && isMaskedNric(row.nricFin)) {
      errors.push(`Row ${sheetRow(i)}: enter the full NRIC/FIN`);
    }
  });
  if (errors.length) throw rowErrors(errors);

  const created = await employeeRepository.createMany(
    rows.map((row) => {
      const { nricFin, ...rest } = withoutLocalPassDetails(row);
      return { ...rest, ...nricChange(nricFin, tenantId) };
    })
  );
  await auditService.record(actor, {
    action: "employee.import",
    entityType: "employee",
    summary: `Imported ${created.length} employees from a spreadsheet`,
  });
  return { imported: created.length };
}
