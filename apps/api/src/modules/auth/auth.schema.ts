import { z } from "zod";
import { newPasswordSchema } from "../../lib/passwords";

export const loginSchema = z.object({
  email: z.email(),
  // Existing passwords may be 8+; new ones must be 12+ (newPasswordSchema)
  password: z.string().min(8).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const codeSchema = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/)),
});

export const recoveryCodeSchema = z.object({
  code: z.string().trim().min(10).max(20),
});

export const forgotPasswordSchema = z.object({ email: z.email().max(255) });

// Reset links and invites
export const setPasswordSchema = z.object({
  token: z.string().min(20).max(100),
  password: newPasswordSchema,
});

// The main app and the IT portal have separate login pages
export type Portal = "staff" | "it";
