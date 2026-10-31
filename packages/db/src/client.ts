import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

// A pool + Drizzle instance for one connection string. No env reads, so
// migrations, seeds and tests can connect as a different role than the app
export function connect(connectionString: string) {
  const pool = new pg.Pool({ connectionString });
  return { pool, db: drizzle(pool, { schema }) };
}

export type Database = ReturnType<typeof connect>["db"];
