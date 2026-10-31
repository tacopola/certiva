import type { Role } from "./session";

export type Department = "hr" | "administrative" | "procurement";

// Which roles can use each department.
// TEMPORARY: for the demo every staff role sees every department.
// To split them again, set administrative to ["admin"] (and procurement as agreed)
// here and in frontend/src/lib/departments.ts
export const DEPARTMENT_ROLES: Record<Department, Role[]> = {
  hr: ["admin", "hr"],
  administrative: ["admin", "hr"],
  procurement: ["admin", "hr"],
};

export function canAccess(role: Role, department: Department): boolean {
  return DEPARTMENT_ROLES[department].includes(role);
}

// Which department owns each kind of expiry item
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
