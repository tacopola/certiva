import { pgTable, serial, varchar, date, timestamp, unique } from "drizzle-orm/pg-core";
import { projectStatusEnum } from "./enums";
import { tenantIdColumn } from "./tenants";

// Projects / sites
export const projects = pgTable(
  "projects",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    code: varchar("code", { length: 50 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    location: varchar("location", { length: 255 }),
    client: varchar("client", { length: 255 }),
    startDate: date("start_date"),
    endDate: date("end_date"),
    status: projectStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("projects_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("projects_tenant_id_code_unique").on(t.tenantId, t.code),
  ]
);
