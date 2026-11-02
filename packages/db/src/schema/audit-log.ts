import { pgTable, serial, varchar, text, integer, timestamp, index, foreignKey } from "drizzle-orm/pg-core";
import { users } from "./users";
import { tenantIdColumn } from "./tenants";
import { auditActorTypeEnum } from "./enums";

// Who did what (shown to tenant admins).
// The email is copied so the entry still makes sense after the user is deleted
export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    actorType: auditActorTypeEnum("actor_type").notNull().default("user"),
    // A user of this tenant; NULL for service admins (their email is kept)
    actorId: integer("actor_id"),
    actorEmail: varchar("actor_email", { length: 255 }),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 50 }),
    entityId: integer("entity_id"),
    summary: text("summary").notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("audit_log_created_at_idx").on(t.createdAt),
    index("audit_log_actor_id_idx").on(t.actorId),
    index("audit_log_tenant_id_idx").on(t.tenantId),
    // ON DELETE SET NULL (actor_id) in SQL; see migration 0015
    foreignKey({
      name: "audit_log_actor_fk",
      columns: [t.tenantId, t.actorId],
      foreignColumns: [users.tenantId, users.id],
    }).onDelete("set null"),
  ]
);
