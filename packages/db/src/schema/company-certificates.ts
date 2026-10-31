import { pgTable, serial, text, integer, date, timestamp, index, foreignKey, unique } from "drizzle-orm/pg-core";
import { certStatusEnum } from "./enums";
import { certifications } from "./certifications";
import { tenantIdColumn } from "./tenants";

// Certificates owned by the company (licences, insurance, permits, ISO)
export const companyCertificates = pgTable(
  "company_certificates",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    certificationId: integer("certification_id").notNull(),
    issueDate: date("issue_date").notNull(),
    expiryDate: date("expiry_date").notNull(),
    customValidityMonths: integer("custom_validity_months"),
    fileUrl: text("file_url"),
    status: certStatusEnum("status").notNull().default("valid"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("company_certificates_certification_id_idx").on(t.certificationId),
    unique("company_certificates_tenant_id_id_unique").on(t.tenantId, t.id),
    foreignKey({
      name: "company_certificates_certification_fk",
      columns: [t.tenantId, t.certificationId],
      foreignColumns: [certifications.tenantId, certifications.id],
    }).onDelete("cascade"),
  ]
);
