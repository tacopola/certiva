import { z } from "zod";

// /:id route param
export const idParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

// Optional text, blank becomes null
export function optionalText(max = 255) {
  return z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
}

// Date as YYYY-MM-DD
export const isoDate = z.iso.date();

// Optional number from a form, "" counts as empty
export const optionalPositiveInt = z.preprocess(
  (v) => (v === "" || v === null ? undefined : v),
  z.coerce.number().int().positive().optional()
);

// Optional date, blank becomes null
export const optionalIsoDate = z.preprocess(
  (v) => (v === "" ? null : v),
  isoDate.nullish().transform((v) => v ?? null)
);

// Optional id: blank clears it, missing leaves it as is
export const optionalId = z.preprocess(
  (v) => (v === "" ? null : v),
  z.coerce
    .number()
    .int()
    .positive()
    .nullish()
    .transform((v) => v ?? null)
);
