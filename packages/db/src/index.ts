import "dotenv/config";
import { AsyncLocalStorage } from "node:async_hooks";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type pg from "pg";
import { connect, type Database } from "./client";
import * as schema from "./schema";

// The only package that talks to Postgres. Apps import query helpers
// (eq, and, sql, ...) from here instead of from drizzle-orm
export * from "drizzle-orm";
export { connect, type Database } from "./client";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL must be set");

// Connects as certiva_app: no table ownership, no BYPASSRLS
const app = connect(process.env.DATABASE_URL);

export const pool = app.pool;

// For platform tables only (tenants). Tenant tables return no rows here:
// RLS needs app.tenant_id, which only withTenant sets
export const platformDb = app.db;

const tenantTx = new AsyncLocalStorage<Database>();

// The current tenant's transaction. Outside withTenant it throws, so a
// forgotten tenant is a loud bug instead of a silently empty result
export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const tx = tenantTx.getStore();
    if (!tx) throw new Error("No tenant context: run this inside withTenant()");
    const value = Reflect.get(tx, prop, tx);
    return typeof value === "function" ? value.bind(tx) : value;
  },
});

// One connection runs one query at a time. Services fire queries in parallel
// (Promise.all), which on a pool spreads over connections but inside a
// transaction all share one, so queue them
function oneQueryAtATime(client: pg.PoolClient): pg.PoolClient {
  let queue: Promise<unknown> = Promise.resolve();
  const query = (...args: unknown[]) => {
    const run = queue.then(() => (client.query as (...a: unknown[]) => Promise<unknown>)(...args));
    queue = run.catch(() => undefined);
    return run;
  };
  return Object.assign(Object.create(client), { query });
}

// Runs fn in one transaction where RLS only sees this tenant's rows.
// set_config(..., true) is transaction-local, so it can't leak to the next
// user of the pooled connection
export async function withTenant<T>(tenantId: number, fn: () => Promise<T>): Promise<T> {
  const client = await app.pool.connect();
  let failed: Error | undefined;
  try {
    return await drizzle(oneQueryAtATime(client), { schema }).transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${String(tenantId)}, true)`);
      return tenantTx.run(tx as unknown as Database, fn);
    });
  } catch (err) {
    failed = err as Error;
    throw err;
  } finally {
    // After a failure, drop the connection rather than reuse it
    client.release(failed);
  }
}
