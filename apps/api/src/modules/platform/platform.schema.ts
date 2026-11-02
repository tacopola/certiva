import { z } from "zod";
import { isValidSubdomain } from "../../lib/tenant-host";

export const createTenantSchema = z.object({
  name: z.string().trim().min(1).max(255),
  subdomain: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(63)
    .refine(isValidSubdomain, "Use lowercase letters, digits and hyphens; some names are reserved"),
  mfaPolicy: z.enum(["optional", "required"]).default("optional"),
  // The first tenant admin, invited by email
  adminName: z.string().trim().min(1).max(255),
  adminEmail: z.email().max(255),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;

export const tenantUserParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive(),
});

export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
