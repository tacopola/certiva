import { pgTable, serial, text, integer, date, timestamp, index, foreignKey, unique } from "drizzle-orm/pg-core";
import { certStatusEnum } from "./enums";
import { employees } from "./employees";
import { certifications } from "./certifications";
import { tenantIdColumn } from "./tenants";

export const employeeCertifications = pgTable(
  "employee_certifications",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    employeeId: integer("employee_id").notNull(),
    certificationId: integer("certification_id").notNull(),
    issueDate: date("issue_date").notNull(),
    expiryDate: date("expiry_date").notNull(),
    // Overrides the type's default validity for this one record
    customValidityMonths: integer("custom_validity_months"),
    fileUrl: text("file_url"),
    status: certStatusEnum("status").notNull().default("valid"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("employee_certifications_employee_id_idx").on(t.employeeId),
    index("employee_certifications_certification_id_idx").on(t.certificationId),
    unique("employee_certifications_tenant_id_id_unique").on(t.tenantId, t.id),
    foreignKey({
      name: "employee_certifications_employee_fk",
      columns: [t.tenantId, t.employeeId],
      foreignColumns: [employees.tenantId, employees.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "employee_certifications_certification_fk",
      columns: [t.tenantId, t.certificationId],
      foreignColumns: [certifications.tenantId, certifications.id],
    }).onDelete("cascade"),
  ]
);
