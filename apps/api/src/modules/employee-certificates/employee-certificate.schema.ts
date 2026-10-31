import { z } from "zod";
import { isoDate, optionalPositiveInt } from "../../lib/validation";
import { employeeTypeSchema } from "../employees/employee.schema";

// Sent as multipart (it has a file), so numbers come in as strings.
// Expiry and status are worked out on the server
export const createEmployeeCertificateSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  certificationId: z.coerce.number().int().positive(),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});

// Import row: employee and type are given by name
export const importEmployeeCertificateSchema = z.object({
  employee: z.string().trim().min(1),
  certification: z.string().trim().min(1),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});

export type ImportEmployeeCertificateRow = z.infer<typeof importEmployeeCertificateSchema>;

export const listEmployeeCertificatesQuerySchema = z.object({
  employeeType: employeeTypeSchema.optional(),
  employeeId: z.coerce.number().int().positive().optional(),
});

export type CreateEmployeeCertificateInput = z.infer<typeof createEmployeeCertificateSchema>;
