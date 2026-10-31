import { z } from "zod";

export const complianceKindSchema = z.enum([
  "employee_certificate",
  "company_certificate",
  "equipment_inspection",
  "work_pass",
  "passport",
]);

export const listComplianceItemsQuerySchema = z.object({
  // Only items expiring within this many days (expired ones always included)
  within: z.coerce.number().int().min(0).max(3650).optional(),
  // Comma separated kinds
  kinds: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",") : undefined))
    .pipe(z.array(complianceKindSchema).optional()),
});

export type ComplianceKind = z.infer<typeof complianceKindSchema>;
export type ListComplianceItemsQuery = z.infer<typeof listComplianceItemsQuerySchema>;
