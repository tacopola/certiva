import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Platform tables: no tenant_id and no RLS. Only certiva_platform (the admin
// host) can read them; certiva_app can't (migration 0020)

// Service admins (the Certiva team). Never members of a tenant. MFA is mandatory
export const platformAdmins = pgTable(
  "platform_admins",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    // Argon2id
    passwordHash: text("password_hash").notNull(),
    // TOTP secret, encrypted with MFA_ENCRYPTION_KEY (context "totp:platform")
    totpSecret: text("totp_secret"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    mfaLastStep: bigint("mfa_last_step", { mode: "number" }),
    active: boolean("active").notNull().default(true),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until"),
    lastLoginAt: timestamp("last_login_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("platform_admins_email_unique").on(sql`lower(${t.email})`)]
);

// Signed-in service admin browsers; like sessions, only the token's SHA-256 is stored
export const platformSessions = pgTable(
  "platform_sessions",
  {
    idHash: text("id_hash").primaryKey(),
    adminId: integer("admin_id")
      .notNull()
      .references(() => platformAdmins.id, { onDelete: "cascade" }),
    // Password accepted, MFA code still to come
    mfaPending: boolean("mfa_pending").notNull().default(false),
    mfaAttempts: integer("mfa_attempts").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 255 }),
  },
  (t) => [index("platform_sessions_admin_id_idx").on(t.adminId)]
);

// Every service admin action and sign-in. Append-only: certiva_platform can
// only INSERT and SELECT. Actions inside a tenant are also in that tenant's audit_log
export const platformAuditLog = pgTable(
  "platform_audit_log",
  {
    id: serial("id").primaryKey(),
    // No FK: the entry outlives the admin
    actorId: integer("actor_id"),
    actorEmail: varchar("actor_email", { length: 255 }),
    action: varchar("action", { length: 100 }).notNull(),
    // The tenant acted on, if any (no FK: kept after a tenant purge)
    tenantId: bigint("tenant_id", { mode: "number" }),
    entityType: varchar("entity_type", { length: 50 }),
    entityId: integer("entity_id"),
    summary: text("summary").notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("platform_audit_log_created_at_idx").on(t.createdAt)]
);
