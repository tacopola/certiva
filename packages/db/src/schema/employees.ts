import { pgTable, serial, text, varchar, timestamp, date, unique } from "drizzle-orm/pg-core";
import { employeeTypeEnum, workPassTypeEnum } from "./enums";
import { tenantIdColumn } from "./tenants";

// People we track. They don't log in.
// Their projects are in employee_projects
export const employees = pgTable(
  "employees",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    name: varchar("name", { length: 255 }).notNull(),
    department: varchar("department", { length: 255 }),
    email: varchar("email", { length: 255 }),
    // The default is only for old rows, new employees must pick a type
    employeeType: employeeTypeEnum("employee_type").notNull().default("worker"),
    // "local" = citizen/PR, null = not recorded yet
    workPassType: workPassTypeEnum("work_pass_type"),
    // NRIC for citizens/PRs, FIN for foreigners (FIN expires). Encrypted with
    // PII_ENCRYPTION_KEY (@certiva/db/crypto); the API only ever returns it masked
    nricFinEnc: text("nric_fin_enc"),
    // The pilot's plaintext column. Always NULL once `pnpm db:migrate` has run its
    // data steps; dropped by a later migration (Phase D)
    nricFinPlaintext: varchar("nric_fin", { length: 20 }),
    finExpiry: date("fin_expiry"),
    // Work permit / pass number and expiry
    workPassNumber: varchar("work_pass_number", { length: 50 }),
    workPassExpiry: date("work_pass_expiry"),
    // Passport details (HR only)
    passportNumber: varchar("passport_number", { length: 50 }),
    passportNationality: varchar("passport_nationality", { length: 100 }),
    passportIssueDate: date("passport_issue_date"),
    passportExpiry: date("passport_expiry"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("employees_tenant_id_id_unique").on(t.tenantId, t.id)]
);
