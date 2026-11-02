import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

// Shown as "Equipment / Machine"
export type EquipmentCategory =
  "lifting" | "earthmoving" | "vehicle" | "scaffolding" | "power_tool" | "other";

export const CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  lifting: "Lifting (crane, hoist, gondola)",
  earthmoving: "Earthmoving (excavator, loader)",
  vehicle: "Vehicle (lorry, van)",
  scaffolding: "Scaffolding",
  power_tool: "Power tools / generators",
  other: "Other",
};

export interface Equipment {
  id: number;
  name: string;
  category: EquipmentCategory;
  identifier: string | null;
  projectId: number | null;
  project: { id: number; code: string; name: string } | null;
  lastInspectionDate: string | null;
  nextInspectionDate: string;
  inspectionFileUrl: string | null;
  notes: string | null;
  status: CertStatus;
}

export const equipmentKey = ["equipment"] as const;

export function useEquipment() {
  return useQuery({ queryKey: equipmentKey, queryFn: () => api<Equipment[]>("/equipment") });
}

// Multipart form, can include the inspection certificate
export function createEquipment(data: FormData) {
  return api<Equipment>("/equipment", { method: "POST", body: data });
}

export function updateEquipment(id: number, data: FormData) {
  return api<Equipment>(`/equipment/${id}`, { method: "PATCH", body: data });
}

export function deleteEquipment(id: number) {
  return api(`/equipment/${id}`, { method: "DELETE" });
}

export function equipmentFileUrl(id: number) {
  return `/api/equipment/${id}/file`;
}
