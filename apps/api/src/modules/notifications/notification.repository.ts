import { desc, eq, inArray, isNotNull, sql, db } from "@certiva/db";
import {
  certifications,
  companyCertificates,
  companyNotificationLog,
  employeeCertifications,
  employees,
  equipment,
  equipmentNotificationLog,
  passportNotificationLog,
  notificationLog,
  workPassNotificationLog,
} from "@certiva/db/schema";
import type { NotificationTier } from "./notification.service";

const STATUS_CASE = sql`
  case
    when expiry_date < current_date then 'expired'
    when expiry_date <= current_date + interval '30 days' then 'expiring_soon'
    else 'valid'
  end::cert_status
`;

// Update the saved status of every certificate
export async function refreshAllStatuses() {
  await db.execute(sql`update employee_certifications set status = ${STATUS_CASE}`);
  await db.execute(sql`update company_certificates set status = ${STATUS_CASE}`);
}

// What could be due

export function listEmployeeCertificatesForScan() {
  return db
    .select({
      id: employeeCertifications.id,
      expiryDate: employeeCertifications.expiryDate,
      holderName: employees.name,
      name: certifications.name,
    })
    .from(employeeCertifications)
    .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
    .innerJoin(certifications, eq(employeeCertifications.certificationId, certifications.id));
}

export function listCompanyCertificatesForScan() {
  return db
    .select({
      id: companyCertificates.id,
      expiryDate: companyCertificates.expiryDate,
      name: certifications.name,
    })
    .from(companyCertificates)
    .innerJoin(certifications, eq(companyCertificates.certificationId, certifications.id));
}

export function listEquipmentForScan() {
  return db
    .select({
      id: equipment.id,
      expiryDate: equipment.nextInspectionDate,
      name: equipment.name,
      identifier: equipment.identifier,
    })
    .from(equipment);
}

export function listWorkPassesForScan() {
  return db
    .select({
      id: employees.id,
      expiryDate: sql<string>`${employees.workPassExpiry}`,
      holderName: employees.name,
      workPassType: employees.workPassType,
    })
    .from(employees)
    .where(isNotNull(employees.workPassExpiry));
}

// What was already sent

export async function listSentForEmployeeCertificates(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: notificationLog.employeeCertId, tier: notificationLog.notificationType })
    .from(notificationLog)
    .where(inArray(notificationLog.employeeCertId, ids));
}

export async function listSentForCompanyCertificates(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: companyNotificationLog.companyCertId,
      tier: companyNotificationLog.notificationType,
    })
    .from(companyNotificationLog)
    .where(inArray(companyNotificationLog.companyCertId, ids));
}

export async function listSentForEquipment(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: equipmentNotificationLog.equipmentId,
      expiryDate: equipmentNotificationLog.expiryDate,
      tier: equipmentNotificationLog.notificationType,
    })
    .from(equipmentNotificationLog)
    .where(inArray(equipmentNotificationLog.equipmentId, ids));
}

export function listPassportsForScan() {
  return db
    .select({
      id: employees.id,
      expiryDate: sql<string>`${employees.passportExpiry}`,
      holderName: employees.name,
    })
    .from(employees)
    .where(isNotNull(employees.passportExpiry));
}

export async function listSentForPassports(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: passportNotificationLog.employeeId,
      expiryDate: passportNotificationLog.expiryDate,
      tier: passportNotificationLog.notificationType,
    })
    .from(passportNotificationLog)
    .where(inArray(passportNotificationLog.employeeId, ids));
}

export async function logPassport(id: number, expiryDate: string, tier: NotificationTier) {
  await db
    .insert(passportNotificationLog)
    .values({ employeeId: id, expiryDate, notificationType: tier })
    .onConflictDoNothing();
}

export async function listSentForWorkPasses(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      id: workPassNotificationLog.employeeId,
      expiryDate: workPassNotificationLog.expiryDate,
      tier: workPassNotificationLog.notificationType,
    })
    .from(workPassNotificationLog)
    .where(inArray(workPassNotificationLog.employeeId, ids));
}

// Save a sent reminder

export async function logEmployeeCertificate(id: number, tier: NotificationTier) {
  await db
    .insert(notificationLog)
    .values({ employeeCertId: id, notificationType: tier })
    .onConflictDoNothing();
}

export async function logCompanyCertificate(id: number, tier: NotificationTier) {
  await db
    .insert(companyNotificationLog)
    .values({ companyCertId: id, notificationType: tier })
    .onConflictDoNothing();
}

export async function logEquipment(id: number, expiryDate: string, tier: NotificationTier) {
  await db
    .insert(equipmentNotificationLog)
    .values({ equipmentId: id, expiryDate, notificationType: tier })
    .onConflictDoNothing();
}

export async function logWorkPass(id: number, expiryDate: string, tier: NotificationTier) {
  await db
    .insert(workPassNotificationLog)
    .values({ employeeId: id, expiryDate, notificationType: tier })
    .onConflictDoNothing();
}

// History for the Reminder log page

export async function listRecentlySent(limit: number) {
  const [employeeCerts, companyCerts, equipmentRows, workPasses, passports] = await Promise.all([
    db
      .select({
        notifiedAt: notificationLog.notifiedAt,
        tier: notificationLog.notificationType,
        recordId: employeeCertifications.id,
        name: certifications.name,
        holderName: employees.name,
        expiryDate: employeeCertifications.expiryDate,
      })
      .from(notificationLog)
      .innerJoin(
        employeeCertifications,
        eq(notificationLog.employeeCertId, employeeCertifications.id)
      )
      .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
      .innerJoin(certifications, eq(employeeCertifications.certificationId, certifications.id))
      .orderBy(desc(notificationLog.notifiedAt))
      .limit(limit),
    db
      .select({
        notifiedAt: companyNotificationLog.notifiedAt,
        tier: companyNotificationLog.notificationType,
        recordId: companyCertificates.id,
        name: certifications.name,
        expiryDate: companyCertificates.expiryDate,
      })
      .from(companyNotificationLog)
      .innerJoin(
        companyCertificates,
        eq(companyNotificationLog.companyCertId, companyCertificates.id)
      )
      .innerJoin(certifications, eq(companyCertificates.certificationId, certifications.id))
      .orderBy(desc(companyNotificationLog.notifiedAt))
      .limit(limit),
    db
      .select({
        notifiedAt: equipmentNotificationLog.notifiedAt,
        tier: equipmentNotificationLog.notificationType,
        recordId: equipment.id,
        name: equipment.name,
        expiryDate: equipmentNotificationLog.expiryDate,
      })
      .from(equipmentNotificationLog)
      .innerJoin(equipment, eq(equipmentNotificationLog.equipmentId, equipment.id))
      .orderBy(desc(equipmentNotificationLog.notifiedAt))
      .limit(limit),
    db
      .select({
        notifiedAt: workPassNotificationLog.notifiedAt,
        tier: workPassNotificationLog.notificationType,
        recordId: employees.id,
        workPassType: employees.workPassType,
        holderName: employees.name,
        expiryDate: workPassNotificationLog.expiryDate,
      })
      .from(workPassNotificationLog)
      .innerJoin(employees, eq(workPassNotificationLog.employeeId, employees.id))
      .orderBy(desc(workPassNotificationLog.notifiedAt))
      .limit(limit),
    db
      .select({
        notifiedAt: passportNotificationLog.notifiedAt,
        tier: passportNotificationLog.notificationType,
        recordId: employees.id,
        holderName: employees.name,
        expiryDate: passportNotificationLog.expiryDate,
      })
      .from(passportNotificationLog)
      .innerJoin(employees, eq(passportNotificationLog.employeeId, employees.id))
      .orderBy(desc(passportNotificationLog.notifiedAt))
      .limit(limit),
  ]);
  return { employeeCerts, companyCerts, equipmentRows, workPasses, passports };
}
