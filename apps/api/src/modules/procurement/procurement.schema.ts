import { z } from "zod";
import { optionalId, optionalIsoDate, optionalText } from "../../lib/validation";

export const procurementCategorySchema = z.enum([
  "architectural",
  "structural",
  "mechanical",
  "electrical",
]);

const procurementStatusSchema = z.enum([
  "requested",
  "approved",
  "ordered",
  "delivered",
  "cancelled",
]);

// Optional amount, blank clears it
const optionalAmount = z.preprocess(
  (v) => (v === "" ? null : v),
  z.coerce
    .number()
    .min(0)
    .max(9_999_999_999)
    .nullish()
    .transform((v) => v ?? null)
);

export const createProcurementItemSchema = z.object({
  category: procurementCategorySchema,
  description: z.string().trim().min(1).max(255),
  projectId: optionalId,
  supplier: optionalText(),
  quantity: z.coerce.number().positive().max(9_999_999_999),
  unit: z.string().trim().min(1).max(30),
  unitPrice: optionalAmount,
  poNumber: optionalText(50),
  requiredBy: optionalIsoDate,
  deliveredOn: optionalIsoDate,
  status: procurementStatusSchema.default("requested"),
  notes: optionalText(2000),
});

export const updateProcurementItemSchema = createProcurementItemSchema.partial();

export const listProcurementQuerySchema = z.object({
  category: procurementCategorySchema.optional(),
});

export type ProcurementCategory = z.infer<typeof procurementCategorySchema>;
export type CreateProcurementItemInput = z.infer<typeof createProcurementItemSchema>;
export type UpdateProcurementItemInput = z.infer<typeof updateProcurementItemSchema>;
