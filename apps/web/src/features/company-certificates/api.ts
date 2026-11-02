import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export interface CompanyCertificate {
  id: number;
  issueDate: string;
  expiryDate: string;
  fileUrl: string | null;
  status: CertStatus;
  certification: { id: number; name: string } | null;
}

export const companyCertificatesKey = ["company-certificates"] as const;

export function useCompanyCertificates() {
  return useQuery({
    queryKey: companyCertificatesKey,
    queryFn: () => api<CompanyCertificate[]>("/company-certificates"),
  });
}

// Multipart form, can include a file
export function createCompanyCertificate(data: FormData) {
  return api<CompanyCertificate>("/company-certificates", { method: "POST", body: data });
}

export function deleteCompanyCertificate(id: number) {
  return api(`/company-certificates/${id}`, { method: "DELETE" });
}

export function companyCertificateFileUrl(id: number) {
  return `/api/company-certificates/${id}/file`;
}
