import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import type { ComplianceKind } from "@/features/compliance/api";

export type ReminderTier = "30_day" | "14_day" | "7_day" | "expired";

export interface ReminderLogEntry {
  kind: ComplianceKind;
  recordId: number;
  name: string;
  holderName: string | null;
  tier: ReminderTier;
  expiryDate: string;
  notifiedAt: string;
}

export function useReminderLog() {
  return useQuery({
    queryKey: ["reminders", "log"],
    queryFn: () => api<ReminderLogEntry[]>("/notifications/log"),
  });
}
