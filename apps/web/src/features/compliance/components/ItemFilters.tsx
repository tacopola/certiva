import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ComplianceItem, ComplianceKind } from "../api";
import { KIND_LABELS } from "../labels";

interface ItemFilterState {
  search: string;
  kind: ComplianceKind | "all";
  status: string;
}

export const emptyItemFilters: ItemFilterState = { search: "", kind: "all", status: "all" };

export function applyItemFilters(items: ComplianceItem[], f: ItemFilterState) {
  const q = f.search.trim().toLowerCase();
  return items
    .filter((i) => f.kind === "all" || i.kind === f.kind)
    .filter((i) => f.status === "all" || i.status === f.status)
    .filter(
      (i) =>
        !q || [i.title, i.holder, i.projectName].some((v) => (v ?? "").toLowerCase().includes(q))
    );
}

// Search, type and status filters
export function ItemFilters({
  value,
  onChange,
  kinds,
}: {
  value: ItemFilterState;
  onChange: (value: ItemFilterState) => void;
  kinds: ComplianceKind[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Input
        placeholder="Search item, person or site…"
        className="w-[220px]"
        value={value.search}
        onChange={(e) => onChange({ ...value, search: e.target.value })}
      />
      {kinds.length > 1 && (
        <Select
          value={value.kind}
          onValueChange={(kind) => onChange({ ...value, kind: kind as ItemFilterState["kind"] })}
        >
          <SelectTrigger className="w-[200px]" aria-label="Type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {kinds.map((k) => (
              <SelectItem key={k} value={k}>
                {KIND_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Select value={value.status} onValueChange={(status) => onChange({ ...value, status })}>
        <SelectTrigger className="w-[160px]" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="valid">Valid</SelectItem>
          <SelectItem value="expiring_soon">Expiring soon</SelectItem>
          <SelectItem value="expired">Expired</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
