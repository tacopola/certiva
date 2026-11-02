import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export type ComplianceKind =
  | "employee_certificate"
  | "company_certificate"
  | "equipment_inspection"
  | "work_pass"
  | "passport";

export type Department = "hr" | "administrative";

export interface ComplianceItem {
  kind: ComplianceKind;
  id: number;
  department: Department;
  title: string;
  holder: string | null;
  projectName: string | null;
  employeeType: "office_staff" | "worker" | null;
  expiryDate: string;
  daysLeft: number;
  status: CertStatus;
}

interface Tally {
  valid: number;
  expiringSoon: number;
  expired: number;
}

export interface ComplianceSummary {
  counts: { employees: number; activeProjects?: number; equipment?: number };
  departments: (Tally & { department: Department })[];
  byKind: (Tally & { kind: ComplianceKind })[];
  attention: ComplianceItem[];
}

export const complianceKey = ["compliance"] as const;

export function useComplianceSummary() {
  return useQuery({
    queryKey: [...complianceKey, "summary"],
    queryFn: () => api<ComplianceSummary>("/compliance/summary"),
  });
}

// within = days ahead (expired always included), leave out for all
export function useComplianceItems(options: { within?: number; kinds?: ComplianceKind[] } = {}) {
  const params = new URLSearchParams();
  if (options.within !== undefined) params.set("within", String(options.within));
  if (options.kinds) params.set("kinds", options.kinds.join(","));
  const qs = params.toString();
  return useQuery({
    queryKey: [...complianceKey, "items", qs],
    queryFn: () => api<ComplianceItem[]>(`/compliance/items${qs ? `?${qs}` : ""}`),
  });
}
