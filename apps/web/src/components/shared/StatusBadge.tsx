import { Badge } from "@/components/ui/badge";

export type CertStatus = "valid" | "expiring_soon" | "expired";

const variantByStatus = {
  valid: "success",
  expiring_soon: "warning",
  expired: "destructive",
} as const;

const labels: Record<string, string> = {
  valid: "Valid",
  expiring_soon: "Expiring soon",
  expired: "Expired",
};

export function statusLabel(status: string): string {
  return labels[status] ?? status;
}

export function StatusBadge({ status }: { status: string }) {
  const variant = variantByStatus[status as keyof typeof variantByStatus] ?? "secondary";
  return <Badge variant={variant}>{labels[status] ?? status}</Badge>;
}
