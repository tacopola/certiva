import {
  bigint,
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { roleEnum, userStatusEnum } from "./enums";
import { tenantIdColumn } from "./tenants";

// Login accounts (admin, hr, it)
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    // Argon2id (bcrypt for accounts that haven't signed in since; rehashed on sign-in).
    // NULL while invited
    passwordHash: text("password_hash"),
    role: roleEnum("role").notNull(),
    // Suspended users can't sign in but keep their history
    status: userStatusEnum("status").notNull().default("active"),
    lastLoginAt: timestamp("last_login_at"),
    // TOTP secret, encrypted with MFA_ENCRYPTION_KEY (@certiva/db/crypto). Set but
    // not enabled while the user is part-way through setup
    totpSecret: text("totp_secret"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    // Last accepted TOTP time step: the same code can't be used twice
    mfaLastStep: bigint("mfa_last_step", { mode: "number" }),
    // Lockout after repeated failed sign-ins (password or MFA code)
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("users_tenant_id_id_unique").on(t.tenantId, t.id),
    // One account per email within a tenant; the same email may exist in other tenants
    uniqueIndex("users_tenant_id_email_unique").on(t.tenantId, sql`lower(${t.email})`),
  ]
);
