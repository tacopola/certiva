import {
  check,
  foreignKey,
  date,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { procurementCategoryEnum, procurementStatusEnum } from "./enums";
import { projects } from "./projects";
import { tenantIdColumn } from "./tenants";

// Purchases, from request to delivery
export const procurementItems = pgTable(
  "procurement_items",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    category: procurementCategoryEnum("category").notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    projectId: integer("project_id"),
    supplier: varchar("supplier", { length: 255 }),
    quantity: numeric("quantity", { precision: 12, scale: 2, mode: "number" }).notNull(),
    unit: varchar("unit", { length: 30 }).notNull(),
    // SGD before GST, empty until quoted
    unitPrice: numeric("unit_price", { precision: 12, scale: 2, mode: "number" }),
    poNumber: varchar("po_number", { length: 50 }),
    requiredBy: date("required_by"),
    deliveredOn: date("delivered_on"),
    status: procurementStatusEnum("status").notNull().default("requested"),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("procurement_items_category_idx").on(t.category),
    index("procurement_items_project_id_idx").on(t.projectId),
    index("procurement_items_tenant_id_idx").on(t.tenantId),
    // ON DELETE SET NULL (project_id) in SQL; see migration 0015
    foreignKey({
      name: "procurement_items_project_fk",
      columns: [t.tenantId, t.projectId],
      foreignColumns: [projects.tenantId, projects.id],
    }).onDelete("set null"),
    check("procurement_items_quantity_positive", sql`${t.quantity} > 0`),
    check("procurement_items_unit_price_non_negative", sql`${t.unitPrice} >= 0`),
  ]
);
