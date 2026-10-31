import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  date,
  timestamp,
  index,
  foreignKey,
  unique,
} from "drizzle-orm/pg-core";
import { equipmentCategoryEnum } from "./enums";
import { projects } from "./projects";
import { tenantIdColumn } from "./tenants";

// Equipment / machines that need regular inspection
export const equipment = pgTable(
  "equipment",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    name: varchar("name", { length: 255 }).notNull(),
    category: equipmentCategoryEnum("category").notNull(),
    // Serial no., vehicle plate or asset tag
    identifier: varchar("identifier", { length: 100 }),
    projectId: integer("project_id"),
    lastInspectionDate: date("last_inspection_date"),
    nextInspectionDate: date("next_inspection_date").notNull(),
    inspectionFileUrl: text("inspection_file_url"),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("equipment_project_id_idx").on(t.projectId),
    unique("equipment_tenant_id_id_unique").on(t.tenantId, t.id),
    // The SQL sets only project_id to null (ON DELETE SET NULL (project_id)),
    // which Drizzle can't express; see migration 0015
    foreignKey({
      name: "equipment_project_fk",
      columns: [t.tenantId, t.projectId],
      foreignColumns: [projects.tenantId, projects.id],
    }).onDelete("set null"),
  ]
);
