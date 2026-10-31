import { count, eq, isNotNull, sql, db } from "@certiva/db";
import {
  certifications,
  companyCertificates,
  employeeCertifications,
  employees,
  equipment,
  projects,
} from "@certiva/db/schema";

// An employee's project names, comma separated
const employeeProjectNames = sql<string | null>`(
  select string_agg(p.name, ', ' order by p.name)
  from employee_projects ep join projects p on p.id = ep.project_id
  where ep.employee_id = ${employees.id}
)`;

// Read-only queries for the compliance pages.
// The tables are small, so the service does the filtering

export function employeeCertificates() {
  return db
    .select({
      id: employeeCertifications.id,
      expiryDate: employeeCertifications.expiryDate,
      title: certifications.name,
      holder: employees.name,
      employeeType: employees.employeeType,
      projectName: employeeProjectNames,
    })
    .from(employeeCertifications)
    .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
    .innerJoin(certifications, eq(employeeCertifications.certificationId, certifications.id));
}

export function companyCertificatesWithType() {
  return db
    .select({
      id: companyCertificates.id,
      expiryDate: companyCertificates.expiryDate,
      title: certifications.name,
    })
    .from(companyCertificates)
    .innerJoin(certifications, eq(companyCertificates.certificationId, certifications.id));
}

export function equipmentInspections() {
  return db
    .select({
      id: equipment.id,
      expiryDate: equipment.nextInspectionDate,
      name: equipment.name,
      identifier: equipment.identifier,
      projectName: projects.name,
    })
    .from(equipment)
    .leftJoin(projects, eq(equipment.projectId, projects.id));
}

export function workPasses() {
  return db
    .select({
      id: employees.id,
      expiryDate: employees.workPassExpiry,
      workPassType: employees.workPassType,
      holder: employees.name,
      employeeType: employees.employeeType,
      projectName: employeeProjectNames,
    })
    .from(employees)
    .where(isNotNull(employees.workPassExpiry));
}

export function passports() {
  return db
    .select({
      id: employees.id,
      expiryDate: employees.passportExpiry,
      holder: employees.name,
      employeeType: employees.employeeType,
      projectName: employeeProjectNames,
    })
    .from(employees)
    .where(isNotNull(employees.passportExpiry));
}

export async function headcounts() {
  const [[e], [p], [q]] = await Promise.all([
    db.select({ n: count() }).from(employees),
    db.select({ n: count() }).from(projects).where(eq(projects.status, "active")),
    db.select({ n: count() }).from(equipment),
  ]);
  return { employees: e.n, activeProjects: p.n, equipment: q.n };
}
