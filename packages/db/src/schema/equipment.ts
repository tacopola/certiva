import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  date,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { equipmentCategoryEnum } from "./enums";
import { projects } from "./projects";

// Equipment / machines that need regular inspection
export const equipment = pgTable(
  "equipment",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    category: equipmentCategoryEnum("category").notNull(),
    // Serial no., vehicle plate or asset tag
    identifier: varchar("identifier", { length: 100 }),
    projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
    lastInspectionDate: date("last_inspection_date"),
    nextInspectionDate: date("next_inspection_date").notNull(),
    inspectionFileUrl: text("inspection_file_url"),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("equipment_project_id_idx").on(t.projectId)]
);
