import { z } from "zod";

export const roleSchema = z.enum(["admin", "hr", "it"]);

const password = z.string().min(8, "Password must be at least 8 characters");

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  role: roleSchema,
  password,
});

// Passwords are changed through reset-password
export const updateUserSchema = createUserSchema.omit({ password: true }).partial();

export const resetPasswordSchema = z.object({ password });

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
