import { z } from "zod";

export const updateSettingsSchema = z.object({
  // MFA for admin and HR accounts. IT accounts always need it
  mfaPolicy: z.enum(["optional", "required"]),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
