import { bigint, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenantStatusEnum } from "./enums";

// Customer companies. A platform table: no tenant_id, no RLS
export const tenants = pgTable("tenants", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
  name: varchar("name", { length: 255 }).notNull(),
  // <subdomain>.<BASE_DOMAIN>
  subdomain: varchar("subdomain", { length: 63 }).notNull().unique(),
  status: tenantStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Every tenant-owned table has this column. It defaults to the tenant set by
// withTenant (current_tenant_id() reads app.tenant_id), and RLS only shows
// rows of that tenant. See migration 0015
export const tenantIdColumn = () =>
  bigint("tenant_id", { mode: "number" })
    .notNull()
    .default(sql`current_tenant_id()`)
    .references(() => tenants.id);
