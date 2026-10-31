CREATE TABLE IF NOT EXISTS "company_certificates" (
	"id" serial PRIMARY KEY NOT NULL,
	"certification_id" integer NOT NULL,
	"issue_date" date NOT NULL,
	"expiry_date" date NOT NULL,
	"custom_validity_months" integer,
	"file_url" text,
	"status" "cert_status" DEFAULT 'valid' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "company_notification_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_cert_id" integer NOT NULL,
	"notified_at" timestamp DEFAULT now() NOT NULL,
	"notification_type" "notification_type" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employee_certifications" ADD COLUMN "file_url" text;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "company_certificates" ADD CONSTRAINT "company_certificates_certification_id_certifications_id_fk" FOREIGN KEY ("certification_id") REFERENCES "public"."certifications"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "company_notification_log" ADD CONSTRAINT "company_notification_log_company_cert_id_company_certificates_id_fk" FOREIGN KEY ("company_cert_id") REFERENCES "public"."company_certificates"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
