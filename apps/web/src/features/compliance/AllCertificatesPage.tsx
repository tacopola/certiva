import { useState } from "react";
import { ComplianceBar } from "@/components/shared/ComplianceBar";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useComplianceItems, type ComplianceKind } from "./api";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { useRowSelection } from "@/lib/useRowSelection";
import { ComplianceItemsTable, itemKey } from "./components/ComplianceItemsTable";
import { downloadComplianceItems } from "./report";
import { applyItemFilters, emptyItemFilters, ItemFilters } from "./components/ItemFilters";

const KINDS: ComplianceKind[] = ["employee_certificate", "company_certificate"];

// Every employee and company certificate (Admin dept)
export function AllCertificatesPage() {
  const items = useComplianceItems({ kinds: KINDS });
  const [filters, setFilters] = useState(emptyItemFilters);
  const all = items.data ?? [];
  const visible = applyItemFilters(all, filters);
  const selection = useRowSelection(visible.map(itemKey));

  if (items.isError) return <LoadError error={items.error} />;
  if (!items.data) return <TableSkeleton rows={8} cols={6} />;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Company-wide compliance</CardTitle>
          <CardDescription>{all.length} employee and company certificates.</CardDescription>
        </CardHeader>
        <CardContent>
          <ComplianceBar
            valid={all.filter((i) => i.status === "valid").length}
            expiringSoon={all.filter((i) => i.status === "expiring_soon").length}
            expired={all.filter((i) => i.status === "expired").length}
          />
        </CardContent>
      </Card>
      <Card className="mt-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>All certificates</CardTitle>
          <div className="flex flex-wrap items-center gap-3">
            <ItemFilters value={filters} onChange={setFilters} kinds={KINDS} />
            <DownloadButton
              selectedCount={selection.selectedCount(all, itemKey)}
              totalCount={visible.length}
              onDownload={() =>
                downloadComplianceItems(
                  "all certificates",
                  selection.rowsToExport(all, visible, itemKey),
                  { includeSite: false }
                )
              }
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ComplianceItemsTable
            items={visible}
            selection={selection}
            showSite={false}
            emptyMessage="No certificates match this filter."
          />
        </CardContent>
      </Card>
    </>
  );
}
