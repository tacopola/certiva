DO $$ BEGIN
 CREATE TYPE "public"."employee_type" AS ENUM('office_staff', 'worker');
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "employee_type" "employee_type" DEFAULT 'worker' NOT NULL;