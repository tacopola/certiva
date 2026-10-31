import { relations } from "drizzle-orm";
import { employees } from "./employees";
import { employeeProjects } from "./employee-projects";
import { projects } from "./projects";
import { equipment } from "./equipment";
import { procurementItems } from "./procurement";
import { certifications } from "./certifications";
import { employeeCertifications } from "./employee-certifications";
import { companyCertificates } from "./company-certificates";
import { notificationLog, companyNotificationLog } from "./notification-logs";

// All relations live here so the table files don't import each other

export const employeesRelations = relations(employees, ({ many }) => ({
  certifications: many(employeeCertifications),
  projectLinks: many(employeeProjects),
}));

export const employeeProjectsRelations = relations(employeeProjects, ({ one }) => ({
  employee: one(employees, { fields: [employeeProjects.employeeId], references: [employees.id] }),
  project: one(projects, { fields: [employeeProjects.projectId], references: [projects.id] }),
}));

export const projectsRelations = relations(projects, ({ many }) => ({
  employeeLinks: many(employeeProjects),
  equipment: many(equipment),
  procurementItems: many(procurementItems),
}));

export const procurementItemsRelations = relations(procurementItems, ({ one }) => ({
  project: one(projects, { fields: [procurementItems.projectId], references: [projects.id] }),
}));

export const equipmentRelations = relations(equipment, ({ one }) => ({
  project: one(projects, { fields: [equipment.projectId], references: [projects.id] }),
}));

export const certificationsRelations = relations(certifications, ({ many }) => ({
  employeeCertifications: many(employeeCertifications),
  companyCertificates: many(companyCertificates),
}));

export const employeeCertificationsRelations = relations(
  employeeCertifications,
  ({ one, many }) => ({
    employee: one(employees, {
      fields: [employeeCertifications.employeeId],
      references: [employees.id],
    }),
    certification: one(certifications, {
      fields: [employeeCertifications.certificationId],
      references: [certifications.id],
    }),
    notifications: many(notificationLog),
  })
);

export const notificationLogRelations = relations(notificationLog, ({ one }) => ({
  employeeCertification: one(employeeCertifications, {
    fields: [notificationLog.employeeCertId],
    references: [employeeCertifications.id],
  }),
}));

export const companyCertificatesRelations = relations(companyCertificates, ({ one, many }) => ({
  certification: one(certifications, {
    fields: [companyCertificates.certificationId],
    references: [certifications.id],
  }),
  notifications: many(companyNotificationLog),
}));

export const companyNotificationLogRelations = relations(companyNotificationLog, ({ one }) => ({
  companyCertificate: one(companyCertificates, {
    fields: [companyNotificationLog.companyCertId],
    references: [companyCertificates.id],
  }),
}));
