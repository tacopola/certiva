-- Split `employees` into login accounts (`users`) and tracked people
-- (`employees`), and collapse the role enum from
-- (employee, manager, hr, super_admin) to (admin, hr).
--
-- Postgres forbids using a value added via `ALTER TYPE ... ADD VALUE`
-- inside the same transaction that added it (and drizzle runs every
-- pending migration file in one transaction), so the role enum is
-- swapped via a new type rather than ALTER TYPE ADD VALUE.

CREATE TYPE "role_new" AS ENUM ('admin', 'hr');
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"role" "role_new" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
-- Carry forward existing hr/super_admin logins (password hash unchanged),
-- remapped to the new two-role scheme. employee/manager rows get no
-- login account going forward, per the role collapse.
INSERT INTO "users" ("name", "email", "password_hash", "role", "created_at")
SELECT "name", "email", "password_hash",
	CASE "role"
		WHEN 'super_admin' THEN 'admin'::"role_new"
		WHEN 'hr' THEN 'hr'::"role_new"
	END,
	"created_at"
FROM "employees"
WHERE "role" IN ('super_admin', 'hr');
--> statement-breakpoint
-- `employees` keeps its id/name/department/email/created_at columns and
-- every existing row untouched (same table, not recreated), so
-- employee_certifications.employee_id needs no changes at all. It just
-- loses its auth columns, since tracked people never log in.
ALTER TABLE "employees" DROP CONSTRAINT "employees_email_unique";
--> statement-breakpoint
ALTER TABLE "employees" ALTER COLUMN "email" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "employees" DROP COLUMN "role";
--> statement-breakpoint
ALTER TABLE "employees" DROP COLUMN "password_hash";
--> statement-breakpoint
-- Nothing references the old 4-value "role" type anymore; swap it out.
DROP TYPE "role";
--> statement-breakpoint
ALTER TYPE "role_new" RENAME TO "role";
