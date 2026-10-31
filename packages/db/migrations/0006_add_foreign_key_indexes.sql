CREATE INDEX "company_certificates_certification_id_idx" ON "company_certificates" USING btree ("certification_id");--> statement-breakpoint
CREATE INDEX "company_notification_log_company_cert_id_idx" ON "company_notification_log" USING btree ("company_cert_id");--> statement-breakpoint
CREATE INDEX "employee_certifications_employee_id_idx" ON "employee_certifications" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "employee_certifications_certification_id_idx" ON "employee_certifications" USING btree ("certification_id");--> statement-breakpoint
CREATE INDEX "notification_log_employee_cert_id_idx" ON "notification_log" USING btree ("employee_cert_id");