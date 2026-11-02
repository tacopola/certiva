import { useQueryClient } from "@tanstack/react-query";
import { currentUserKey } from "@/features/auth/api";
import { certTypesKey } from "@/features/certification-types/api";
import { companyCertificatesKey } from "@/features/company-certificates/api";
import { complianceKey } from "@/features/compliance/api";
import { employeeCertificatesKey } from "@/features/employee-certificates/api";
import { employeesKey } from "@/features/employees/api";
import { equipmentKey } from "@/features/equipment/api";
import { procurementKey } from "@/features/procurement/api";
import { projectsKey } from "@/features/projects/api";
import { settingsKey } from "@/features/settings/api";
import { teamsKey } from "@/features/teams/api";
import { usersKey } from "@/features/users/api";

// Cached data, by name
const KEYS = {
  audit: ["audit-log"],
  certTypes: certTypesKey,
  companyCertificates: companyCertificatesKey,
  compliance: complianceKey,
  currentUser: currentUserKey,
  employeeCertificates: employeeCertificatesKey,
  employees: employeesKey,
  equipment: equipmentKey,
  procurement: procurementKey,
  projects: projectsKey,
  settings: settingsKey,
  teams: teamsKey,
  users: usersKey,
} as const;

type DataName = keyof typeof KEYS;

// What else to reload when each kind of data changes.
// The one place to update when a page starts showing data from another area
const AFFECTS = {
  // Deleting a type also deletes its records
  certTypes: ["employeeCertificates", "companyCertificates", "compliance"],
  companyCertificates: ["compliance"],
  employeeCertificates: ["compliance"],
  // Certificate lists show names, sites count headcount and non-compliant workers
  employees: ["employeeCertificates", "projects", "compliance"],
  // Sites count their equipment
  equipment: ["projects", "compliance"],
  procurement: [],
  // Employees list their sites, equipment shows its site
  projects: ["employees", "equipment", "compliance"],
  settings: [],
  // Deleting a team removes its members and any reminder setting that used it
  teams: ["users", "settings"],
  // Editing your own account changes the name in the sidebar; teams count members
  users: ["currentUser", "teams"],
} satisfies Record<string, DataName[]>;

export type Changed = keyof typeof AFFECTS;

// Reload after a change, e.g. refresh("employees") after adding an employee.
// Every change is also written to the audit log, so that reloads too
export function useRefresh() {
  const queryClient = useQueryClient();
  return async (changed: Changed) => {
    const names: DataName[] = [changed, ...AFFECTS[changed], "audit"];
    await Promise.all(names.map((name) => queryClient.invalidateQueries({ queryKey: KEYS[name] })));
  };
}
