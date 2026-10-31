import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { formatDateTime } from "@/lib/format";
import type { RowSelection } from "@/lib/useRowSelection";
import type { AuditEntry } from "../api";

function actionVariant(action: string) {
  if (
    action === "auth.login_failed" ||
    action === "auth.login_blocked" ||
    action.endsWith(".delete")
  ) {
    return "destructive" as const;
  }
  if (action.endsWith(".deactivate") || action.endsWith(".reset_password"))
    return "warning" as const;
  return "secondary" as const;
}

export function AuditTable({
  entries,
  compact = false,
  selection,
}: {
  entries: AuditEntry[];
  compact?: boolean;
  // Adds row checkboxes
  selection?: RowSelection<number>;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {selection && <SelectAllHead selection={selection} />}
          <TableHead>When</TableHead>
          <TableHead>Who</TableHead>
          <TableHead>Action</TableHead>
          <TableHead>Details</TableHead>
          {!compact && <TableHead>IP</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.length === 0 && (
          <TableRow>
            <TableCell
              colSpan={(compact ? 4 : 5) + (selection ? 1 : 0)}
              className="py-8 text-center text-muted-foreground"
            >
              No activity recorded.
            </TableCell>
          </TableRow>
        )}
        {entries.map((e) => (
          <TableRow key={e.id}>
            {selection && <SelectRowCell selection={selection} rowKey={e.id} label={e.action} />}
            <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
              {formatDateTime(e.createdAt)}
            </TableCell>
            <TableCell className="text-foreground">{e.actorEmail ?? "—"}</TableCell>
            <TableCell>
              <Badge variant={actionVariant(e.action)} className="font-mono text-[11px]">
                {e.action}
              </Badge>
            </TableCell>
            <TableCell className="text-muted-foreground">{e.summary}</TableCell>
            {!compact && (
              <TableCell className="tabular-nums text-xs text-muted-foreground">
                {e.ipAddress ?? "—"}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
