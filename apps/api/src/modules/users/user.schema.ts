import { z } from "zod";

export const roleSchema = z.enum(["admin", "hr", "it"]);

// No password: the user sets their own through the emailed invite
export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  role: roleSchema,
});

export const updateUserSchema = createUserSchema.partial();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
