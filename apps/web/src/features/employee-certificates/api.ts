import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import type { CertStatus } from "@/components/shared/StatusBadge";
import type { EmployeeType } from "@/features/employees/api";

export interface EmployeeCertificate {
  id: number;
  employeeId: number;
  issueDate: string;
  expiryDate: string;
  fileUrl: string | null;
  status: CertStatus;
  certification: { id: number; name: string } | null;
}

export const employeeCertificatesKey = ["employee-certificates"] as const;

export function useEmployeeCertificates(employeeType: EmployeeType) {
  return useQuery({
    queryKey: [...employeeCertificatesKey, employeeType],
    queryFn: () =>
      api<EmployeeCertificate[]>(`/employee-certificates?employeeType=${employeeType}`),
  });
}

// One employee's records (profile page)
export function useEmployeeCertificatesFor(employeeId: number) {
  return useQuery({
    queryKey: [...employeeCertificatesKey, "employee", employeeId],
    queryFn: () => api<EmployeeCertificate[]>(`/employee-certificates?employeeId=${employeeId}`),
  });
}

// Multipart form, can include a file
export function createEmployeeCertificate(data: FormData) {
  return api<EmployeeCertificate>("/employee-certificates", { method: "POST", body: data });
}

export function deleteEmployeeCertificate(id: number) {
  return api(`/employee-certificates/${id}`, { method: "DELETE" });
}

export function employeeCertificateFileUrl(id: number) {
  return `/api/employee-certificates/${id}/file`;
}
