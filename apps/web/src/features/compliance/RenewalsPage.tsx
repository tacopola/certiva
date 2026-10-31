import { useState } from "react";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KIND_DEPARTMENT, KIND_PLURALS } from "./labels";
import { useComplianceItems, type ComplianceKind, type Department } from "./api";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { useRowSelection } from "@/lib/useRowSelection";
import { ComplianceItemsTable, itemKey } from "./components/ComplianceItemsTable";
import { downloadComplianceItems } from "./report";
import { applyItemFilters, emptyItemFilters, ItemFilters } from "./components/ItemFilters";

const WINDOWS = [30, 60, 90, 180];

// Renewals for one department
export function RenewalsPage({ department }: { department: Department }) {
  const [within, setWithin] = useState(60);
  const [filters, setFilters] = useState(emptyItemFilters);
  const kinds = (Object.keys(KIND_DEPARTMENT) as ComplianceKind[]).filter(
    (k) => KIND_DEPARTMENT[k] === department
  );
  const items = useComplianceItems({ within, kinds });

  const all = items.data ?? [];
  const visible = applyItemFilters(all, filters);
  const selection = useRowSelection(visible.map(itemKey));

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Due within {within} days</CardTitle>
          <CardDescription>
            {kinds.map((k) => KIND_PLURALS[k].toLowerCase()).join(", ")} ·{" "}
            {items.data ? `${visible.length} item${visible.length === 1 ? "" : "s"}, ` : ""}
            expired always included.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select value={String(within)} onValueChange={(v) => setWithin(Number(v))}>
            <SelectTrigger className="w-[150px]" aria-label="Window">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WINDOWS.map((w) => (
                <SelectItem key={w} value={String(w)}>
                  Next {w} days
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ItemFilters value={filters} onChange={setFilters} kinds={kinds} />
          <DownloadButton
            selectedCount={selection.selectedCount(all, itemKey)}
            totalCount={visible.length}
            onDownload={() =>
              downloadComplianceItems(
                `${department === "hr" ? "human resource" : "administrative"} renewals next ${within} days`,
                selection.rowsToExport(all, visible, itemKey),
                { includeSite: false }
              )
            }
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {items.isError ? (
          <LoadError error={items.error} />
        ) : !items.data ? (
          <div className="p-5">
            <TableSkeleton rows={6} cols={6} />
          </div>
        ) : (
          <ComplianceItemsTable
            items={visible}
            showDepartment={false}
            showSite={false}
            selection={selection}
            emptyMessage={`Nothing expires in the next ${within} days.`}
          />
        )}
      </CardContent>
    </Card>
  );
}
