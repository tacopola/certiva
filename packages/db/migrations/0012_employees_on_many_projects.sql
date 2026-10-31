CREATE TABLE "employee_projects" (
	"employee_id" integer NOT NULL,
	"project_id" integer NOT NULL,
	"assigned_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "employee_projects_employee_id_project_id_pk" PRIMARY KEY("employee_id","project_id")
);
--> statement-breakpoint
ALTER TABLE "employees" DROP CONSTRAINT "employees_project_id_projects_id_fk";
--> statement-breakpoint
DROP INDEX "employees_project_id_idx";--> statement-breakpoint
ALTER TABLE "employee_projects" ADD CONSTRAINT "employee_projects_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_projects" ADD CONSTRAINT "employee_projects_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employee_projects_project_id_idx" ON "employee_projects" USING btree ("project_id");--> statement-breakpoint
-- Keep every existing assignment: copy each employee's single site into the new table.
INSERT INTO "employee_projects" ("employee_id", "project_id") SELECT "id", "project_id" FROM "employees" WHERE "project_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "employees" DROP COLUMN "project_id";