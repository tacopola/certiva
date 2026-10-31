import { pgTable, serial, varchar, integer } from "drizzle-orm/pg-core";

// Certification types, e.g. "OSHA 30"
export const certifications = pgTable("certifications", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  issuingBody: varchar("issuing_body", { length: 255 }),
  validityMonths: integer("validity_months").notNull(),
});
