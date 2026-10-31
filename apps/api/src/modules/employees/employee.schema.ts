import { z } from "zod";
import { nricInputSchema } from "../../lib/nric";
import { optionalIsoDate, optionalText } from "../../lib/validation";

export const employeeTypeSchema = z.enum(["office_staff", "worker"]);

const workPassTypeSchema = z.enum(["work_permit", "s_pass", "employment_pass", "local"]);

// New employees must pick office_staff or worker
export const createEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(255),
  department: optionalText(),
  email: optionalText().pipe(z.email().max(255).nullable()),
  employeeType: employeeTypeSchema,
  // Blank = not recorded
  workPassType: z
    .preprocess((v) => (v === "" ? null : v), workPassTypeSchema.nullish())
    .transform((v) => v ?? null),
  // Encrypted before it reaches the database; returned masked
  nricFin: nricInputSchema,
  finExpiry: optionalIsoDate,
  workPassNumber: optionalText(50),
  workPassExpiry: optionalIsoDate,
  passportNumber: optionalText(50),
  passportNationality: optionalText(100),
  passportIssueDate: optionalIsoDate,
  passportExpiry: optionalIsoDate,
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const listEmployeesQuerySchema = z.object({
  type: employeeTypeSchema.optional(),
});

export type EmployeeType = z.infer<typeof employeeTypeSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
