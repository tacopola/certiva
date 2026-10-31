import type { Role } from "@/features/auth/api";

export type Department = "hr" | "administrative" | "procurement";

// Which roles see each department in the sidebar.
// The backend (backend/src/lib/departments.ts) is what really controls access.
// TEMPORARY: for the demo every staff role sees every department.
// To split them again, change it here and in the backend file
const DEPARTMENT_ROLES: Record<Department, Role[]> = {
  hr: ["admin", "hr"],
  administrative: ["admin", "hr"],
  procurement: ["admin", "hr"],
};

export function canAccess(role: Role, department: Department): boolean {
  return DEPARTMENT_ROLES[department].includes(role);
}
