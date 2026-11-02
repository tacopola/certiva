import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";

export type ProcurementCategory = "architectural" | "structural" | "mechanical" | "electrical";
export type ProcurementStatus = "requested" | "approved" | "ordered" | "delivered" | "cancelled";

export const CATEGORIES: Record<ProcurementCategory, { label: string; examples: string }> = {
  architectural: {
    label: "Architectural",
    examples: "Doors, windows, tiles, ceiling boards, sanitary ware, paint",
  },
  structural: {
    label: "Structural",
    examples: "Rebar, ready-mix concrete, structural steel, formwork, precast",
  },
  mechanical: {
    label: "Mechanical",
    examples: "ACMV, plumbing & sanitary pipes, pumps, fire protection",
  },
  electrical: {
    label: "Electrical",
    examples: "Cables, distribution boards, lighting, conduits, switchgear",
  },
};

export const STATUS_LABELS: Record<ProcurementStatus, string> = {
  requested: "Requested",
  approved: "Approved",
  ordered: "Ordered",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export interface ProcurementItem {
  id: number;
  category: ProcurementCategory;
  description: string;
  projectId: number | null;
  project: { id: number; code: string; name: string } | null;
  supplier: string | null;
  quantity: number;
  unit: string;
  unitPrice: number | null;
  total: number | null;
  poNumber: string | null;
  requiredBy: string | null;
  deliveredOn: string | null;
  status: ProcurementStatus;
  late: boolean;
  notes: string | null;
}

// Blank strings clear optional fields
export interface ProcurementInput {
  category: ProcurementCategory;
  description: string;
  projectId: string;
  supplier: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  poNumber: string;
  requiredBy: string;
  deliveredOn: string;
  status: ProcurementStatus;
  notes: string;
}

interface ProcurementSummary {
  open: number;
  late: number;
  openValue: number;
}

export const procurementKey = ["procurement"] as const;

export function useProcurementItems(category: ProcurementCategory) {
  return useQuery({
    queryKey: [...procurementKey, category],
    queryFn: () => api<ProcurementItem[]>(`/procurement?category=${category}`),
  });
}

// All trades (for the calendar)
export function useAllProcurementItems(enabled = true) {
  return useQuery({
    queryKey: [...procurementKey, "all"],
    queryFn: () => api<ProcurementItem[]>("/procurement"),
    enabled,
  });
}

export function useProcurementSummary(enabled = true) {
  return useQuery({
    queryKey: [...procurementKey, "summary"],
    queryFn: () => api<ProcurementSummary>("/procurement/summary"),
    enabled,
  });
}

export function createProcurementItem(input: ProcurementInput) {
  return api<ProcurementItem>("/procurement", { method: "POST", body: input });
}

export function updateProcurementItem(id: number, input: Partial<ProcurementInput>) {
  return api<ProcurementItem>(`/procurement/${id}`, { method: "PATCH", body: input });
}

export function deleteProcurementItem(id: number) {
  return api(`/procurement/${id}`, { method: "DELETE" });
}

// Show S$ instead of a plain $
const amount = new Intl.NumberFormat("en-SG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value: number | null): string {
  return value === null ? "—" : `S$${amount.format(value)}`;
}
