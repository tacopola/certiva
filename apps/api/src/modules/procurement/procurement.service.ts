import { daysUntil } from "../../lib/cert-expiry";
import { BadRequestError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as projectRepository from "../projects/project.repository";
import * as procurementRepository from "./procurement.repository";
import type {
  CreateProcurementItemInput,
  ProcurementCategory,
  UpdateProcurementItemInput,
} from "./procurement.schema";

const CLOSED = new Set(["delivered", "cancelled"]);

function withComputed<
  T extends {
    quantity: number;
    unitPrice: number | null;
    status: string;
    requiredBy: string | null;
  },
>(item: T) {
  return {
    ...item,
    total: item.unitPrice === null ? null : Math.round(item.quantity * item.unitPrice * 100) / 100,
    // Still open after the needed-by date
    late: !CLOSED.has(item.status) && item.requiredBy !== null && daysUntil(item.requiredBy) < 0,
  };
}

export async function list(filter: { category?: ProcurementCategory }) {
  return (await procurementRepository.list(filter)).map(withComputed);
}

// Numbers for the Overview page
export async function summary() {
  const items = await list({});
  const open = items.filter((i) => !CLOSED.has(i.status));
  return {
    open: open.length,
    late: open.filter((i) => i.late).length,
    openValue: Math.round(open.reduce((sum, i) => sum + (i.total ?? 0), 0) * 100) / 100,
  };
}

const today = () => new Date().toISOString().slice(0, 10);

async function assertProjectExists(projectId: number | null | undefined) {
  if (projectId && !(await projectRepository.findById(projectId))) {
    throw new BadRequestError("Invalid projectId");
  }
}

export async function create(actor: Actor, input: CreateProcurementItemInput) {
  await assertProjectExists(input.projectId);
  const item = await procurementRepository.create({
    ...input,
    deliveredOn: input.status === "delivered" ? (input.deliveredOn ?? today()) : input.deliveredOn,
  });
  await auditService.record(actor, {
    action: "procurement.create",
    entityType: "procurement_item",
    entityId: item.id,
    summary: `Added ${item.category} procurement: ${item.quantity} ${item.unit} ${item.description}`,
  });
  return withComputed(item);
}

export async function update(actor: Actor, id: number, input: UpdateProcurementItemInput) {
  const existing = await procurementRepository.findById(id);
  if (!existing) throw new NotFoundError("Procurement item not found");
  await assertProjectExists(input.projectId);

  // Use today as the delivered date if none was given
  const deliveredOn =
    input.status === "delivered" && existing.status !== "delivered" && !input.deliveredOn
      ? today()
      : input.deliveredOn;
  const item = (await procurementRepository.update(id, { ...input, deliveredOn }))!;

  await auditService.record(actor, {
    action: "procurement.update",
    entityType: "procurement_item",
    entityId: id,
    summary:
      item.status !== existing.status
        ? `${item.description}: ${existing.status} → ${item.status}`
        : `Updated procurement item ${item.description}`,
  });
  return withComputed(item);
}

export async function remove(actor: Actor, id: number) {
  const existing = await procurementRepository.findById(id);
  if (!existing || !(await procurementRepository.remove(id))) {
    throw new NotFoundError("Procurement item not found");
  }
  await auditService.record(actor, {
    action: "procurement.delete",
    entityType: "procurement_item",
    entityId: id,
    summary: `Deleted ${existing.category} procurement: ${existing.description}`,
  });
}
