import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";

export interface CertType {
  id: number;
  name: string;
  issuingBody: string | null;
  validityMonths: number;
}

interface CertTypeInput {
  name: string;
  // Blank clears it
  issuingBody: string;
  validityMonths: number;
}

export const certTypesKey = ["certification-types"] as const;

export function useCertTypes() {
  return useQuery({
    queryKey: certTypesKey,
    queryFn: () => api<CertType[]>("/certification-types"),
  });
}

export function createCertType(input: CertTypeInput) {
  return api<CertType>("/certification-types", { method: "POST", body: input });
}

export function updateCertType(id: number, input: CertTypeInput) {
  return api<CertType>(`/certification-types/${id}`, { method: "PATCH", body: input });
}

export function deleteCertType(id: number) {
  return api(`/certification-types/${id}`, { method: "DELETE" });
}
