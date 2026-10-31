import { pgTable, serial, integer, timestamp, date, index, unique, foreignKey } from "drizzle-orm/pg-core";
import { notificationTypeEnum } from "./enums";
import { employeeCertifications } from "./employee-certifications";
import { companyCertificates } from "./company-certificates";
import { equipment } from "./equipment";
import { employees } from "./employees";
import { tenantIdColumn } from "./tenants";

// One row per reminder sent, so each one only goes out once
export const notificationLog = pgTable(
  "notification_log",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    employeeCertId: integer("employee_cert_id").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [
    index("notification_log_employee_cert_id_idx").on(t.employeeCertId),
    index("notification_log_tenant_id_idx").on(t.tenantId),
    unique().on(t.employeeCertId, t.notificationType),
    foreignKey({
      name: "notification_log_employee_cert_fk",
      columns: [t.tenantId, t.employeeCertId],
      foreignColumns: [employeeCertifications.tenantId, employeeCertifications.id],
    }).onDelete("cascade"),
  ]
);

export const companyNotificationLog = pgTable(
  "company_notification_log",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    companyCertId: integer("company_cert_id").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [
    index("company_notification_log_company_cert_id_idx").on(t.companyCertId),
    index("company_notification_log_tenant_id_idx").on(t.tenantId),
    unique().on(t.companyCertId, t.notificationType),
    foreignKey({
      name: "company_notification_log_company_cert_fk",
      columns: [t.tenantId, t.companyCertId],
      foreignColumns: [companyCertificates.tenantId, companyCertificates.id],
    }).onDelete("cascade"),
  ]
);

// These get renewed in place, so the expiry date is part of the key.
// A new date starts a new round of reminders
export const equipmentNotificationLog = pgTable(
  "equipment_notification_log",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    equipmentId: integer("equipment_id").notNull(),
    expiryDate: date("expiry_date").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [
    index("equipment_notification_log_tenant_id_idx").on(t.tenantId),
    unique().on(t.equipmentId, t.expiryDate, t.notificationType),
    foreignKey({
      name: "equipment_notification_log_equipment_fk",
      columns: [t.tenantId, t.equipmentId],
      foreignColumns: [equipment.tenantId, equipment.id],
    }).onDelete("cascade"),
  ]
);

export const workPassNotificationLog = pgTable(
  "work_pass_notification_log",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    employeeId: integer("employee_id").notNull(),
    expiryDate: date("expiry_date").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [
    index("work_pass_notification_log_tenant_id_idx").on(t.tenantId),
    unique().on(t.employeeId, t.expiryDate, t.notificationType),
    foreignKey({
      name: "work_pass_notification_log_employee_fk",
      columns: [t.tenantId, t.employeeId],
      foreignColumns: [employees.tenantId, employees.id],
    }).onDelete("cascade"),
  ]
);

export const passportNotificationLog = pgTable(
  "passport_notification_log",
  {
    id: serial("id").primaryKey(),
    tenantId: tenantIdColumn(),
    employeeId: integer("employee_id").notNull(),
    expiryDate: date("expiry_date").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [
    index("passport_notification_log_tenant_id_idx").on(t.tenantId),
    unique().on(t.employeeId, t.expiryDate, t.notificationType),
    foreignKey({
      name: "passport_notification_log_employee_fk",
      columns: [t.tenantId, t.employeeId],
      foreignColumns: [employees.tenantId, employees.id],
    }).onDelete("cascade"),
  ]
);
