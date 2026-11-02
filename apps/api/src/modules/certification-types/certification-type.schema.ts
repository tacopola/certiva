import { z } from "zod";
import { optionalText } from "../../lib/validation";

export const createCertificationTypeSchema = z.object({
  name: z.string().trim().min(1).max(255),
  issuingBody: optionalText(),
  validityMonths: z.coerce.number().int().positive(),
});

export const updateCertificationTypeSchema = createCertificationTypeSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export type CreateCertificationTypeInput = z.infer<typeof createCertificationTypeSchema>;
export type UpdateCertificationTypeInput = z.infer<typeof updateCertificationTypeSchema>;
