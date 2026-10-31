CREATE TABLE "passport_notification_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"expiry_date" date NOT NULL,
	"notified_at" timestamp DEFAULT now() NOT NULL,
	"notification_type" "notification_type" NOT NULL,
	CONSTRAINT "passport_notification_log_employee_id_expiry_date_notification_type_unique" UNIQUE("employee_id","expiry_date","notification_type")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_secret" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totp_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "passport_expiry" date;--> statement-breakpoint
ALTER TABLE "passport_notification_log" ADD CONSTRAINT "passport_notification_log_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;