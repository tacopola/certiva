import { useState } from "react";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { PageHeader } from "@/components/shared/PageHeader";
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { fetchAllAuditEntries, useAuditLog } from "./api";
import { AuditTable } from "./components/AuditTable";

const PAGE_SIZE = 50;

// Action filters
const CATEGORIES = [
  { value: "all", label: "All activity" },
  { value: "auth.", label: "Sign-ins" },
  { value: "user.", label: "Account changes" },
  { value: "employee.", label: "Employees" },
  { value: "employee_certificate.", label: "Employee certificates" },
  { value: "company_certificate.", label: "Company certificates" },
  { value: "certification_type.", label: "Certification types" },
  { value: "project.", label: "Projects" },
  { value: "equipment.", label: "Equipment / Machine" },
  { value: "procurement.", label: "Procurement" },
];

export function AuditLogPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(0);
  const log = useAuditLog({
    q: search.trim() || undefined,
    action: category === "all" ? undefined : category,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });
  const total = log.data?.total ?? 0;
  // Ticks stay across pages, changing a filter clears them
  const selection = useRowSelection((log.data?.entries ?? []).map((e) => e.id));

  async function download() {
    const matching = await fetchAllAuditEntries({
      q: search.trim() || undefined,
      action: category === "all" ? undefined : category,
    });
    const entries = selection.rowsToExport(matching, matching, (e) => e.id);
    await downloadReport("audit log", [
      sheet("Audit log", entries, [
        { header: "When", value: (e) => formatDateTime(e.createdAt), width: 20 },
        { header: "Who", value: (e) => e.actorEmail, width: 28 },
        { header: "Action", value: (e) => e.action, width: 26 },
        { header: "Details", value: (e) => e.summary, width: 60 },
        { header: "IP", value: (e) => e.ipAddress, width: 16 },
      ]),
    ]);
  }
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who signed in and who changed what, newest first."
      />
      <main className="flex-1 px-8 py-6">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <CardTitle>
              {total} event{total === 1 ? "" : "s"}
            </CardTitle>
            <div className="flex items-center gap-3">
              <Input
                placeholder="Search summary or email…"
                className="w-[220px]"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                  selection.clear();
                }}
              />
              <Select
                value={category}
                onValueChange={(v) => {
                  setCategory(v);
                  setPage(0);
                  selection.clear();
                }}
              >
                <SelectTrigger className="w-[200px]" aria-label="Category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <DownloadButton
                selectedCount={selection.size}
                totalCount={total}
                onDownload={download}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {log.isError ? (
              <LoadError error={log.error} />
            ) : !log.data ? (
              <div className="p-5">
                <TableSkeleton rows={8} cols={4} />
              </div>
            ) : (
              <>
                <AuditTable entries={log.data.entries} selection={selection} />
                <div className="flex items-center justify-between border-t border-border px-5 py-3 text-sm text-muted-foreground">
                  <span>
                    Page {page + 1} of {lastPage + 1}
                    {log.data.entries[0] &&
                      ` · newest shown ${formatDateTime(log.data.entries[0].createdAt)}`}
                  </span>
                  <div className="space-x-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page === 0}
                      onClick={() => setPage(page - 1)}
                    >
                      Newer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page >= lastPage}
                      onClick={() => setPage(page + 1)}
                    >
                      Older
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
