import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";

export interface AuditEntry {
  id: number;
  actorId: number | null;
  actorEmail: string | null;
  action: string;
  entityType: string | null;
  entityId: number | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}

interface AuditQuery {
  q?: string;
  // Prefix, e.g. "user."
  action?: string;
  limit: number;
  offset: number;
}

function auditParams(query: AuditQuery) {
  const params = new URLSearchParams({ limit: String(query.limit), offset: String(query.offset) });
  if (query.q) params.set("q", query.q);
  if (query.action) params.set("action", query.action);
  return params;
}

export function useAuditLog(query: AuditQuery) {
  const params = auditParams(query);
  return useQuery({
    queryKey: ["audit-log", params.toString()],
    queryFn: () => api<{ entries: AuditEntry[]; total: number }>(`/audit-logs?${params}`),
    placeholderData: keepPreviousData,
  });
}

// All entries for the filters, page by page (max 200 per page)
export async function fetchAllAuditEntries(filters: Pick<AuditQuery, "q" | "action">) {
  const all: AuditEntry[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = await api<{ entries: AuditEntry[]; total: number }>(
      `/audit-logs?${auditParams({ ...filters, limit: 200, offset })}`
    );
    all.push(...page.entries);
    if (page.entries.length === 0 || all.length >= page.total) return all;
  }
}
