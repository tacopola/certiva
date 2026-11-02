import type { Permission } from "@certiva/shared";

// Display groups for expiry items, and the team setting that gets their reminders
export type Department = "hr" | "administrative";

type ComplianceKind =
  | "employee_certificate"
  | "company_certificate"
  | "equipment_inspection"
  | "work_pass"
  | "passport";

export const KIND_DEPARTMENT: Record<ComplianceKind, Department> = {
  employee_certificate: "hr",
  work_pass: "hr",
  passport: "hr",
  company_certificate: "administrative",
  equipment_inspection: "administrative",
};

// What you need to see individual items of each kind
const KIND_PERMISSION: Record<ComplianceKind, Permission> = {
  employee_certificate: "records.read",
  work_pass: "employees.read",
  passport: "employees.read",
  company_certificate: "records.read",
  equipment_inspection: "assets.read",
};

export const ALL_KINDS = Object.keys(KIND_DEPARTMENT) as ComplianceKind[];

export function canSeeKind(permissions: readonly Permission[], kind: ComplianceKind): boolean {
  return permissions.includes(KIND_PERMISSION[kind]);
}
