CREATE TYPE "public"."procurement_category" AS ENUM('architectural', 'structural', 'mechanical', 'electrical');--> statement-breakpoint
CREATE TYPE "public"."procurement_status" AS ENUM('requested', 'approved', 'ordered', 'delivered', 'cancelled');--> statement-breakpoint
CREATE TABLE "procurement_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"category" "procurement_category" NOT NULL,
	"description" varchar(255) NOT NULL,
	"project_id" integer,
	"supplier" varchar(255),
	"quantity" numeric(12, 2) NOT NULL,
	"unit" varchar(30) NOT NULL,
	"unit_price" numeric(12, 2),
	"po_number" varchar(50),
	"required_by" date,
	"delivered_on" date,
	"status" "procurement_status" DEFAULT 'requested' NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "procurement_items_quantity_positive" CHECK ("procurement_items"."quantity" > 0),
	CONSTRAINT "procurement_items_unit_price_non_negative" CHECK ("procurement_items"."unit_price" >= 0)
);
--> statement-breakpoint
ALTER TABLE "procurement_items" ADD CONSTRAINT "procurement_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "procurement_items_category_idx" ON "procurement_items" USING btree ("category");--> statement-breakpoint
CREATE INDEX "procurement_items_project_id_idx" ON "procurement_items" USING btree ("project_id");