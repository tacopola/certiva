import { pgTable, serial, text, varchar, timestamp, boolean } from "drizzle-orm/pg-core";
import { roleEnum } from "./enums";

// Login accounts (admin, hr, it)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  // Deactivated users can't log in but keep their history
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at"),
  // 2FA for IT. The secret is stored encrypted (see lib/totp.ts)
  totpSecret: text("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
