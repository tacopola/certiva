CREATE TYPE "public"."equipment_category" AS ENUM('lifting', 'earthmoving', 'vehicle', 'scaffolding', 'power_tool', 'other');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('active', 'on_hold', 'completed');--> statement-breakpoint
CREATE TYPE "public"."work_pass_type" AS ENUM('work_permit', 's_pass', 'employment_pass');--> statement-breakpoint
ALTER TYPE "public"."role" ADD VALUE 'it';--> statement-breakpoint
CREATE TABLE "projects" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(255) NOT NULL,
	"location" varchar(255),
	"client" varchar(255),
	"start_date" date,
	"end_date" date,
	"status" "project_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "projects_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "equipment" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"category" "equipment_category" NOT NULL,
	"identifier" varchar(100),
	"project_id" integer,
	"last_inspection_date" date,
	"next_inspection_date" date NOT NULL,
	"inspection_file_url" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "equipment_notification_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"equipment_id" integer NOT NULL,
	"expiry_date" date NOT NULL,
	"notified_at" timestamp DEFAULT now() NOT NULL,
	"notification_type" "notification_type" NOT NULL,
	CONSTRAINT "equipment_notification_log_equipment_id_expiry_date_notification_type_unique" UNIQUE("equipment_id","expiry_date","notification_type")
);
--> statement-breakpoint
CREATE TABLE "work_pass_notification_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"expiry_date" date NOT NULL,
	"notified_at" timestamp DEFAULT now() NOT NULL,
	"notification_type" "notification_type" NOT NULL,
	CONSTRAINT "work_pass_notification_log_employee_id_expiry_date_notification_type_unique" UNIQUE("employee_id","expiry_date","notification_type")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_id" integer,
	"actor_email" varchar(255),
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(50),
	"entity_id" integer,
	"summary" text NOT NULL,
	"ip_address" varchar(64),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "project_id" integer;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "work_pass_type" "work_pass_type";--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "work_pass_number" varchar(50);--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "work_pass_expiry" date;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_notification_log" ADD CONSTRAINT "equipment_notification_log_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_pass_notification_log" ADD CONSTRAINT "work_pass_notification_log_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "equipment_project_id_idx" ON "equipment" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "audit_log_created_at_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_log_actor_id_idx" ON "audit_log" USING btree ("actor_id");--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employees_project_id_idx" ON "employees" USING btree ("project_id");