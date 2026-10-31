import { DownloadButton } from "@/components/shared/DownloadButton";
import { PageHeader } from "@/components/shared/PageHeader";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KIND_LABELS } from "@/features/compliance/labels";
import { formatDateTime } from "@/lib/format";
import { useReminderLog, type ReminderLogEntry, type ReminderTier } from "./api";

const TIERS: Record<
  ReminderTier,
  { label: string; variant: "secondary" | "warning" | "destructive" }
> = {
  "30_day": { label: "30 days before", variant: "secondary" },
  "14_day": { label: "14 days before", variant: "secondary" },
  "7_day": { label: "7 days before", variant: "warning" },
  expired: { label: "Expired / overdue", variant: "destructive" },
};

// Log rows have no id, this combination is unique
const entryKey = (e: ReminderLogEntry) =>
  `${e.kind}-${e.recordId}-${e.expiryDate}-${e.tier}-${e.notifiedAt}`;

export function ReminderLogPage() {
  const log = useReminderLog();
  const entries = log.data ?? [];
  const selection = useRowSelection(entries.map(entryKey));

  function download() {
    return downloadReport("reminder log", [
      sheet("Reminder log", selection.rowsToExport(entries, entries, entryKey), [
        { header: "Sent", value: (e) => formatDateTime(e.notifiedAt), width: 20 },
        { header: "Item", value: (e) => e.name, width: 26 },
        { header: "Holder", value: (e) => e.holderName, width: 22 },
        { header: "Type", value: (e) => KIND_LABELS[e.kind], width: 28 },
        { header: "Expiry / due", value: (e) => e.expiryDate, width: 14 },
        { header: "Reminder", value: (e) => TIERS[e.tier].label, width: 18 },
      ]),
    ]);
  }

  return (
    <>
      <PageHeader
        title="Reminder log"
        description="Expiry reminder emails sent automatically to admin and HR accounts."
      />
      <main className="flex-1 px-8 py-6">
        {log.isError ? (
          <LoadError error={log.error} />
        ) : !log.data ? (
          <TableSkeleton rows={8} cols={5} />
        ) : (
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle>Recent reminders</CardTitle>
                <CardDescription>
                  Reminders go out 30, 14 and 7 days before expiry, and again on expiry. Showing the
                  latest {log.data.length}.
                </CardDescription>
              </div>
              <DownloadButton
                selectedCount={selection.selectedCount(entries, entryKey)}
                totalCount={entries.length}
                onDownload={download}
              />
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SelectAllHead selection={selection} />
                    <TableHead>Sent</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Expiry / due</TableHead>
                    <TableHead>Reminder</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {log.data.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        No reminders have been sent yet.
                      </TableCell>
                    </TableRow>
                  )}
                  {log.data.map((e) => (
                    <TableRow key={entryKey(e)}>
                      <SelectRowCell selection={selection} rowKey={entryKey(e)} label={e.name} />
                      <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                        {formatDateTime(e.notifiedAt)}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-foreground">{e.name}</p>
                        {e.holderName && (
                          <p className="text-xs text-muted-foreground">{e.holderName}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{KIND_LABELS[e.kind]}</TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {e.expiryDate}
                      </TableCell>
                      <TableCell>
                        <Badge variant={TIERS[e.tier].variant}>{TIERS[e.tier].label}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </main>
    </>
  );
}
