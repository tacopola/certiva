CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"tenant_id" bigint DEFAULT current_tenant_id() NOT NULL,
	"key" varchar(50) NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roles_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "roles_tenant_id_key_unique" UNIQUE("tenant_id","key")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"tenant_id" bigint DEFAULT current_tenant_id() NOT NULL,
	"team_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	CONSTRAINT "team_members_team_id_user_id_pk" PRIMARY KEY("team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"tenant_id" bigint DEFAULT current_tenant_id() NOT NULL,
	"name" varchar(100) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "teams_tenant_id_id_unique" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"tenant_id" bigint DEFAULT current_tenant_id() NOT NULL,
	"user_id" integer PRIMARY KEY NOT NULL,
	"role_id" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "employee_team_id" integer;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "company_team_id" integer;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_fk" FOREIGN KEY ("tenant_id","team_id") REFERENCES "public"."teams"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_fk" FOREIGN KEY ("tenant_id","user_id") REFERENCES "public"."users"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_fk" FOREIGN KEY ("tenant_id","user_id") REFERENCES "public"."users"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_fk" FOREIGN KEY ("tenant_id","role_id") REFERENCES "public"."roles"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "team_members_user_id_idx" ON "team_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_tenant_id_name_unique" ON "teams" USING btree ("tenant_id",lower("name"));--> statement-breakpoint
CREATE INDEX "user_roles_role_id_idx" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_employee_team_fk" FOREIGN KEY ("tenant_id","employee_team_id") REFERENCES "public"."teams"("tenant_id","id") ON DELETE SET NULL ("employee_team_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_company_team_fk" FOREIGN KEY ("tenant_id","company_team_id") REFERENCES "public"."teams"("tenant_id","id") ON DELETE SET NULL ("company_team_id") ON UPDATE no action;--> statement-breakpoint
-- Backfill (runs as the owner, so tenant_id is set explicitly).
-- System roles for every tenant. Their permissions are in @certiva/shared
INSERT INTO "roles" ("tenant_id", "key", "name", "is_system")
SELECT t.id, r.key, r.name, true
FROM "tenants" t
CROSS JOIN (VALUES ('tenant_admin', 'Tenant admin'), ('user', 'User'), ('viewer', 'Viewer')) AS r(key, name);--> statement-breakpoint
-- Pilot roles: it -> Tenant admin; admin and hr -> User (plus a team, below). users.role is dropped by 0019
INSERT INTO "user_roles" ("tenant_id", "user_id", "role_id")
SELECT u.tenant_id, u.id, r.id
FROM "users" u
JOIN "roles" r ON r.tenant_id = u.tenant_id
  AND r.key = CASE u.role::text WHEN 'it' THEN 'tenant_admin' ELSE 'user' END;--> statement-breakpoint
-- The pilot's departments become teams, which route reminders
INSERT INTO "teams" ("tenant_id", "name")
SELECT t.id, n.name FROM "tenants" t CROSS JOIN (VALUES ('HR'), ('Administrative')) AS n(name);--> statement-breakpoint
INSERT INTO "team_members" ("tenant_id", "team_id", "user_id")
SELECT u.tenant_id, tm.id, u.id
FROM "users" u
JOIN "teams" tm ON tm.tenant_id = u.tenant_id
  AND tm.name = CASE u.role::text WHEN 'hr' THEN 'HR' WHEN 'admin' THEN 'Administrative' END;--> statement-breakpoint
-- HR gets employee items; Administrative gets company certificates and equipment
INSERT INTO "tenant_settings" ("tenant_id", "employee_team_id", "company_team_id")
SELECT t.id,
       (SELECT id FROM "teams" WHERE tenant_id = t.id AND name = 'HR'),
       (SELECT id FROM "teams" WHERE tenant_id = t.id AND name = 'Administrative')
FROM "tenants" t
ON CONFLICT ("tenant_id") DO UPDATE
SET "employee_team_id" = EXCLUDED."employee_team_id", "company_team_id" = EXCLUDED."company_team_id";--> statement-breakpoint
-- The new tables are tenant-owned
SELECT enable_tenant_rls(t::regclass) FROM unnest(ARRAY['roles','user_roles','teams','team_members']) AS t;
