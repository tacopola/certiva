import { pgTable, serial, text, varchar, timestamp, boolean, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { roleEnum } from "./enums";
import { tenantIdColumn } from "./tenants";

// Login accounts (admin, hr, it)
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull(),
    // Deactivated users can't log in but keep their history
    active: boolean("active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at"),
    // 2FA for IT. The secret is stored encrypted (see lib/totp.ts)
    totpSecret: text("totp_secret"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("users_tenant_id_id_unique").on(t.tenantId, t.id),
    // One account per email within a tenant; the same email may exist in other tenants
    uniqueIndex("users_tenant_id_email_unique").on(t.tenantId, sql`lower(${t.email})`),
  ]
);
