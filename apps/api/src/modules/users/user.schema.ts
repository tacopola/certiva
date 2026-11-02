import { z } from "zod";
import { ROLE_KEYS } from "@certiva/shared";

export const roleSchema = z.enum(ROLE_KEYS);

// No password: the user sets their own through the emailed invite
export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  role: roleSchema,
  // Teams only decide who gets reminders
  teamIds: z.array(z.int().positive()).max(50).optional(),
});

export const updateUserSchema = createUserSchema.partial();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
