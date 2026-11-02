import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenantIdColumn } from "./tenants";
import { users } from "./users";

// Roles grant permissions. The system roles (tenant_admin, user, viewer) are seeded
// for every tenant; their permissions are in @certiva/shared, not in this table
export const roles = pgTable(
  "roles",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    key: varchar("key", { length: 50 }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("roles_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("roles_tenant_id_key_unique").on(t.tenantId, t.key),
  ]
);

// One role per user for now (the primary key), until custom roles
export const userRoles = pgTable(
  "user_roles",
  {
    tenantId: tenantIdColumn(),
    userId: integer("user_id").primaryKey(),
    roleId: integer("role_id").notNull(),
  },
  (t) => [
    index("user_roles_role_id_idx").on(t.roleId),
    foreignKey({
      name: "user_roles_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [users.tenantId, users.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "user_roles_role_fk",
      columns: [t.tenantId, t.roleId],
      foreignColumns: [roles.tenantId, roles.id],
    }),
  ]
);

// Teams only decide who gets reminders. They grant no permissions
export const teams = pgTable(
  "teams",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    name: varchar("name", { length: 100 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("teams_tenant_id_id_unique").on(t.tenantId, t.id),
    uniqueIndex("teams_tenant_id_name_unique").on(t.tenantId, sql`lower(${t.name})`),
  ]
);

export const teamMembers = pgTable(
  "team_members",
  {
    tenantId: tenantIdColumn(),
    teamId: integer("team_id").notNull(),
    userId: integer("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.userId] }),
    index("team_members_user_id_idx").on(t.userId),
    foreignKey({
      name: "team_members_team_fk",
      columns: [t.tenantId, t.teamId],
      foreignColumns: [teams.tenantId, teams.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "team_members_user_fk",
      columns: [t.tenantId, t.userId],
      foreignColumns: [users.tenantId, users.id],
    }).onDelete("cascade"),
  ]
);
