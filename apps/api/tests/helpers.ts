import type { IncomingMessage, ServerResponse } from "node:http";
import type { Express } from "express";
import { connect, eq, platformDb, sql } from "@certiva/db";
import { systemRoleRows } from "@certiva/db/roles";
import { roles, tenants } from "@certiva/db/schema";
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

// Creates a tenant (with its system roles) if missing. Needs the owner connection:
// the app role can't write tenants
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
    const tenant = await tenantBySubdomain(subdomain);
    await db.insert(roles).values(systemRoleRows(tenant.id)).onConflictDoNothing();
  } finally {
    await pool.end();
  }
  return tenantBySubdomain(subdomain);
}

// Deletes a test tenant and everything in it (owner connection, so no RLS)
export async function purgeTenant(id: number) {
  const { db, pool } = connect(process.env.TEST_OWNER_DATABASE_URL!);
  try {
    await db.transaction(async (tx) => {
      for (const table of [
        "audit_log",
        "sessions",
        "auth_tokens",
        "mfa_recovery_codes",
        "team_members",
        "user_roles",
        "tenant_settings",
        "users",
        "roles",
        "teams",
      ]) {
        await tx.execute(sql`delete from ${sql.identifier(table)} where tenant_id = ${id}`);
      }
      await tx.delete(tenants).where(eq(tenants.id, id));
    });
  } finally {
    await pool.end();
  }
}

interface Layer {
  handle: ((...args: never[]) => unknown) & { permission?: string; stack?: Layer[] };
  route?: { path: string; methods: Record<string, boolean>; stack: Layer[] };
}

// Every route in MODULES with the permission its middleware declares (undefined = none)
export function routeTable(modules: [string, { stack: unknown[] }][]) {
  const routes: { method: string; path: string; permission?: string }[] = [];
  for (const [mount, router] of modules) {
    // router.use(...) middleware applies to the routes after it
    const before: Layer["handle"][] = [];
    for (const layer of router.stack as Layer[]) {
      if (!layer.route) {
        before.push(layer.handle);
        continue;
      }
      const handlers = [...before, ...layer.route.stack.map((l) => l.handle)];
      const permission = handlers.find((h) => h.permission)?.permission;
      for (const method of Object.keys(layer.route.methods)) {
        routes.push({ method, path: `/api${mount}${layer.route.path === "/" ? "" : layer.route.path}`, permission });
      }
    }
  }
  return routes;
}
