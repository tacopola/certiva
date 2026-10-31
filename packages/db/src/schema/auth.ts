import {
  bigint,
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { authTokenPurposeEnum, mfaPolicyEnum } from "./enums";
import { tenantIdColumn, tenants } from "./tenants";
import { users } from "./users";
import { sql } from "drizzle-orm";

// Per-tenant settings. A missing row means the defaults
export const tenantSettings = pgTable("tenant_settings", {
  tenantId: bigint("tenant_id", { mode: "number" })
    .primaryKey()
    .default(sql`current_tenant_id()`)
    .references(() => tenants.id),
  // Whether admin/hr must use MFA. IT always must
  mfaPolicy: mfaPolicyEnum("mfa_policy").notNull().default("optional"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Signed-in browsers. The cookie holds a random token; only its SHA-256 is stored.
// Deleting the row signs that browser out
export const sessions = pgTable(
  "sessions",
  {
    idHash: text("id_hash").primaryKey(),
    tenantId: tenantIdColumn(),
    userId: integer("user_id").notNull(),
    // Password accepted, MFA code still to come: can only reach the MFA endpoints
    mfaPending: boolean("mfa_pending").notNull().default(false),
    mfaAttempts: integer("mfa_attempts").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 255 }),
  },
  (t) => [
    index("sessions_user_id_idx").on(t.userId),
    foreignKey({
      name: "sessions_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [users.tenantId, users.id],
    }).onDelete("cascade"),
  ]
);

// Single-use links: password reset and invites. Only the token's SHA-256 is stored
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    userId: integer("user_id").notNull(),
    purpose: authTokenPurposeEnum("purpose").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("auth_tokens_user_id_idx").on(t.userId),
    foreignKey({
      name: "auth_tokens_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [users.tenantId, users.id],
    }).onDelete("cascade"),
  ]
);

// One-time MFA recovery codes, stored as SHA-256
export const mfaRecoveryCodes = pgTable(
  "mfa_recovery_codes",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    userId: integer("user_id").notNull(),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("mfa_recovery_codes_user_id_idx").on(t.userId),
    foreignKey({
      name: "mfa_recovery_codes_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [users.tenantId, users.id],
    }).onDelete("cascade"),
  ]
);
