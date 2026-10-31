import { pgTable, serial, varchar, integer, unique } from "drizzle-orm/pg-core";
import { tenantIdColumn } from "./tenants";

// Certification types, e.g. "OSHA 30"
export const certifications = pgTable(
  "certifications",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    name: varchar("name", { length: 255 }).notNull(),
    issuingBody: varchar("issuing_body", { length: 255 }),
    validityMonths: integer("validity_months").notNull(),
  },
  (t) => [unique("certifications_tenant_id_id_unique").on(t.tenantId, t.id)]
);
