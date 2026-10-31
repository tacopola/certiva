import { pgTable, serial, text, integer, date, timestamp, index } from "drizzle-orm/pg-core";
import { certStatusEnum } from "./enums";
import { employees } from "./employees";
import { certifications } from "./certifications";

export const employeeCertifications = pgTable(
  "employee_certifications",
  {
    id: serial("id").primaryKey(),
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    certificationId: integer("certification_id")
      .notNull()
      .references(() => certifications.id, { onDelete: "cascade" }),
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
  ]
);
