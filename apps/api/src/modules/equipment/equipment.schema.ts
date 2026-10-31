import { z } from "zod";
import { isoDate, optionalId, optionalIsoDate, optionalText } from "../../lib/validation";

const equipmentCategorySchema = z.enum([
  "lifting",
  "earthmoving",
  "vehicle",
  "scaffolding",
  "power_tool",
  "other",
]);

// Sent as multipart (it can have the inspection certificate)
export const createEquipmentSchema = z.object({
  name: z.string().trim().min(1).max(255),
  category: equipmentCategorySchema,
  identifier: optionalText(100),
  projectId: optionalId,
  lastInspectionDate: optionalIsoDate,
  nextInspectionDate: isoDate,
  notes: optionalText(2000),
});

// Import row: the site is given by project code
export const importEquipmentSchema = createEquipmentSchema
  .omit({ projectId: true })
  .extend({ site: optionalText(50) });

export type ImportEquipmentRow = z.infer<typeof importEquipmentSchema>;

export const updateEquipmentSchema = createEquipmentSchema.partial();

export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;
export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;
