import type { IncomingMessage, ServerResponse } from "node:http";
import type { Express } from "express";
import { connect, eq, platformDb } from "@certiva/db";
import { tenants } from "@certiva/db/schema";
import { env } from "../src/config/env";

export const hostOf = (subdomain: string) => `${subdomain}.${env.BASE_DOMAIN}`;

// The app as reached on one tenant's host (supertest itself connects to 127.0.0.1)
export function onTenant(app: Express, subdomain: string) {
  return (req: IncomingMessage, res: ServerResponse) => {
    req.headers.host = hostOf(subdomain);
    app(req, res);
  };
}

export async function tenantBySubdomain(subdomain: string) {
  const [tenant] = await platformDb.select().from(tenants).where(eq(tenants.subdomain, subdomain));
  if (!tenant) throw new Error(`No tenant "${subdomain}"`);
  return tenant;
}

// Creates a tenant if missing. Needs the owner connection: the app role can't write tenants
export async function ensureTenant(
  subdomain: string,
  name: string,
  status: "active" | "suspended" = "active"
) {
  const url = process.env.TEST_OWNER_DATABASE_URL;
  if (!url) throw new Error("TEST_OWNER_DATABASE_URL must be set (the migration role)");
  const { db, pool } = connect(url);
  try {
    await db.insert(tenants).values({ name, subdomain, status }).onConflictDoNothing();
  } finally {
    await pool.end();
  }
  return tenantBySubdomain(subdomain);
}
