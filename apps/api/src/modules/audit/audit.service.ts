import type { Actor } from "../../lib/session";
import * as auditRepository from "./audit.repository";
import type { ListAuditLogQuery } from "./audit.schema";

interface AuditEntry {
  // e.g. "user.create"
  action: string;
  entityType?: string;
  entityId?: number;
  // Shown as-is to tenant admins
  summary: string;
}

// Saves an audit entry. Errors are only logged because the action already worked
export async function record(actor: Actor | null, entry: AuditEntry, actorEmail?: string) {
  try {
    await auditRepository.insert({
      ...entry,
      // Service admins aren't users of the tenant: their email identifies them
      actorType: actor?.platform ? "platform_admin" : "user",
      actorId: actor && !actor.platform ? actor.id : null,
      actorEmail: actor?.email ?? actorEmail ?? null,
      ipAddress: actor?.ip ?? null,
    });
  } catch (err) {
    console.error("[audit] failed to record", entry, err);
  }
}

export function list(query: ListAuditLogQuery) {
  return auditRepository.list(query);
}
