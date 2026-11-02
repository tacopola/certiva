import { ConflictError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as teamRepository from "./team.repository";
import type { TeamInput } from "./team.schema";

export function list() {
  return teamRepository.list();
}

async function assertNameFree(name: string, exceptId?: number) {
  if (await teamRepository.nameTaken(name, exceptId)) {
    throw new ConflictError("A team with this name already exists");
  }
}

export async function create(actor: Actor, { name }: TeamInput) {
  await assertNameFree(name);
  const team = await teamRepository.create(name);
  await auditService.record(actor, {
    action: "team.create",
    entityType: "team",
    entityId: team.id,
    summary: `Created team ${name}`,
  });
  return team;
}

export async function rename(actor: Actor, id: number, { name }: TeamInput) {
  const existing = await teamRepository.findById(id);
  if (!existing) throw new NotFoundError("Team not found");
  await assertNameFree(name, id);
  const team = await teamRepository.rename(id, name);
  if (existing.name !== name) {
    await auditService.record(actor, {
      action: "team.update",
      entityType: "team",
      entityId: id,
      summary: `Renamed team ${existing.name} → ${name}`,
    });
  }
  return team;
}

export async function remove(actor: Actor, id: number) {
  const existing = await teamRepository.findById(id);
  if (!existing) throw new NotFoundError("Team not found");
  await teamRepository.remove(id);
  await auditService.record(actor, {
    action: "team.delete",
    entityType: "team",
    entityId: id,
    summary: `Deleted team ${existing.name}`,
  });
}
