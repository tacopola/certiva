import { pgEnum } from "drizzle-orm/pg-core";

export const tenantStatusEnum = pgEnum("tenant_status", ["active", "suspended"]);

// invited = no password yet (set through the invite link)
export const userStatusEnum = pgEnum("user_status", ["invited", "active", "suspended"]);

// MFA for users and viewers. Tenant admins always need it
export const mfaPolicyEnum = pgEnum("mfa_policy", ["optional", "required"]);

// Who wrote an audit entry: a tenant user, a service admin (acting in the tenant) or a job
export const auditActorTypeEnum = pgEnum("audit_actor_type", ["user", "platform_admin", "system"]);

export const authTokenPurposeEnum = pgEnum("auth_token_purpose", ["password_reset", "invite"]);

export const employeeTypeEnum = pgEnum("employee_type", ["office_staff", "worker"]);

export const certStatusEnum = pgEnum("cert_status", ["valid", "expiring_soon", "expired"]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "30_day",
  "14_day",
  "7_day",
  "expired",
]);

// Singapore work pass types. "local" = citizen/PR, no pass needed
export const workPassTypeEnum = pgEnum("work_pass_type", [
  "work_permit",
  "s_pass",
  "employment_pass",
  "local",
]);

export const projectStatusEnum = pgEnum("project_status", ["active", "on_hold", "completed"]);

export const equipmentCategoryEnum = pgEnum("equipment_category", [
  "lifting",
  "earthmoving",
  "vehicle",
  "scaffolding",
  "power_tool",
  "other",
]);

// Procurement trades
export const procurementCategoryEnum = pgEnum("procurement_category", [
  "architectural",
  "structural",
  "mechanical",
  "electrical",
]);

export const procurementStatusEnum = pgEnum("procurement_status", [
  "requested",
  "approved",
  "ordered",
  "delivered",
  "cancelled",
]);
