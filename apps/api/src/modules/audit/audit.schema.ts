import { z } from "zod";

export const listAuditLogQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  // Prefix, e.g. "user."
  action: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ListAuditLogQuery = z.infer<typeof listAuditLogQuerySchema>;
