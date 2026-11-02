CREATE TYPE "public"."audit_actor_type" AS ENUM('user', 'platform_admin', 'system');--> statement-breakpoint
CREATE TABLE "platform_admins" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"totp_secret" text,
	"totp_enabled" boolean DEFAULT false NOT NULL,
	"mfa_last_step" bigint,
	"active" boolean DEFAULT true NOT NULL,
	"failed_login_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp,
	"last_login_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_id" integer,
	"actor_email" varchar(255),
	"action" varchar(100) NOT NULL,
	"tenant_id" bigint,
	"entity_type" varchar(50),
	"entity_id" integer,
	"summary" text NOT NULL,
	"ip_address" varchar(64),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_sessions" (
	"id_hash" text PRIMARY KEY NOT NULL,
	"admin_id" integer NOT NULL,
	"mfa_pending" boolean DEFAULT false NOT NULL,
	"mfa_attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_seen_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"ip" varchar(64),
	"user_agent" varchar(255)
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "actor_type" "audit_actor_type" DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_sessions" ADD CONSTRAINT "platform_sessions_admin_id_platform_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."platform_admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "platform_admins_email_unique" ON "platform_admins" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "platform_audit_log_created_at_idx" ON "platform_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "platform_sessions_admin_id_idx" ON "platform_sessions" USING btree ("admin_id");--> statement-breakpoint
-- The admin host's role (target §4.3): platform tables, and tenant tables under RLS
-- like certiva_app. Created without LOGIN; its password is set outside the repo
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'certiva_platform') THEN
    CREATE ROLE certiva_platform NOLOGIN NOBYPASSRLS;
  END IF;
END $$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO certiva_platform--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO certiva_platform--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO certiva_platform--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO certiva_platform--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO certiva_platform--> statement-breakpoint
-- The platform audit log is append-only
REVOKE UPDATE, DELETE ON "platform_audit_log" FROM certiva_platform--> statement-breakpoint
-- Tenant hosts (certiva_app) never see platform tables; 0015's default privileges granted them
REVOKE ALL ON "platform_admins", "platform_sessions", "platform_audit_log" FROM certiva_app--> statement-breakpoint
REVOKE ALL ON SEQUENCE "platform_admins_id_seq", "platform_audit_log_id_seq" FROM certiva_app;
