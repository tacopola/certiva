import { eq, platformDb } from "@certiva/db";
import { tenants } from "@certiva/db/schema";

// tenants is a platform table (no RLS); the app role can only read it

export async function findBySubdomain(subdomain: string) {
  const [row] = await platformDb.select().from(tenants).where(eq(tenants.subdomain, subdomain));
  return row;
}

export function listActive() {
  return platformDb.select().from(tenants).where(eq(tenants.status, "active")).orderBy(tenants.id);
}

export type Tenant = typeof tenants.$inferSelect;
