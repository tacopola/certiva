import { z } from "zod";
import { isoDate, optionalPositiveInt } from "../../lib/validation";

// Sent as multipart (it has a file). Expiry and status are worked out on the server
export const createCompanyCertificateSchema = z.object({
  certificationId: z.coerce.number().int().positive(),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});

export type CreateCompanyCertificateInput = z.infer<typeof createCompanyCertificateSchema>;
