import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export type EmployeeType = "office_staff" | "worker";

// "local" = citizen/PR, no pass
export type WorkPassType = "work_permit" | "s_pass" | "employment_pass" | "local";

export const WORK_PASS_LABELS: Record<WorkPassType, string> = {
  work_permit: "Work Permit",
  s_pass: "S Pass",
  employment_pass: "E Pass",
  local: "Local (SG citizen / PR)",
};

// Pass type label, "Not recorded" if empty
export const workPassLabel = (type: WorkPassType | null) =>
  type ? WORK_PASS_LABELS[type] : "Not recorded";

export interface Employee {
  id: number;
  name: string;
  department: string | null;
  email: string | null;
  employeeType: EmployeeType;
  // Can be on several projects
  projects: { id: number; code: string; name: string }[];
  workPassType: WorkPassType | null;
  // NRIC or FIN, masked (*****567D). The full value: revealNric (audited)
  nricFin: string | null;
  finExpiry: string | null;
  // Shown as work permit no. and expiry
  workPassNumber: string | null;
  workPassExpiry: string | null;
  workPassStatus: CertStatus | null;
  passportNumber: string | null;
  passportNationality: string | null;
  passportIssueDate: string | null;
  passportExpiry: string | null;
  passportStatus: CertStatus | null;
}

interface EmployeeInput {
  name: string;
  // Blank clears it
  department: string;
  // Blank clears it
  email: string;
  employeeType: EmployeeType;
}

export interface WorkPassInput {
  // "" = not recorded
  workPassType: WorkPassType | "";
  nricFin: string;
  finExpiry: string;
  workPassNumber: string;
  workPassExpiry: string;
}

// Locals only keep their NRIC.
// With no pass type, only the NRIC/FIN is kept
export function cleanWorkPass(input: WorkPassInput): WorkPassInput {
  if (input.workPassType && input.workPassType !== "local") return input;
  return { ...input, finExpiry: "", workPassNumber: "", workPassExpiry: "" };
}

// Blank clears it
export interface PassportInput {
  passportNumber: string;
  passportNationality: string;
  passportIssueDate: string;
  passportExpiry: string;
}

export const employeesKey = ["employees"] as const;

export function useEmployees(type?: EmployeeType) {
  return useQuery({
    queryKey: [...employeesKey, type ?? "all"],
    queryFn: () => api<Employee[]>(type ? `/employees?type=${type}` : "/employees"),
  });
}

export function createEmployee(input: EmployeeInput) {
  return api<Employee>("/employees", { method: "POST", body: input });
}

export function updateEmployee(id: number, input: EmployeeInput) {
  return api<Employee>(`/employees/${id}`, { method: "PATCH", body: input });
}

export function useEmployee(id: number) {
  return useQuery({
    queryKey: [...employeesKey, "one", id],
    queryFn: () => api<Employee>(`/employees/${id}`),
  });
}

export function updateWorkPass(id: number, input: WorkPassInput) {
  return api<Employee>(`/employees/${id}`, { method: "PATCH", body: input });
}

export function updatePassport(id: number, input: PassportInput) {
  return api<Employee>(`/employees/${id}`, { method: "PATCH", body: input });
}

export function deleteEmployee(id: number) {
  return api(`/employees/${id}`, { method: "DELETE" });
}

// The full NRIC/FIN. Every call is recorded in the audit log
export function revealNric(id: number) {
  return api<{ nricFin: string | null }>(`/employees/${id}/nric`);
}
