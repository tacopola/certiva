import { Link } from "react-router";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDaysLeft } from "@/lib/format";
import type { RowSelection } from "@/lib/useRowSelection";
import type { ComplianceItem } from "../api";
import { DEPARTMENT_LABELS, KIND_LABELS, pageFor } from "../labels";

// Certificates, inspections and passes in one list, most urgent first
export const itemKey = (item: ComplianceItem) => `${item.kind}-${item.id}`;

export function ComplianceItemsTable({
  items,
  showDepartment = false,
  showSite = true,
  emptyMessage = "Nothing here.",
  selection,
}: {
  items: ComplianceItem[];
  showDepartment?: boolean;
  showSite?: boolean;
  emptyMessage?: string;
  // Adds row checkboxes
  selection?: RowSelection<string>;
}) {
  const cols = 5 + Number(showDepartment) + Number(showSite) + Number(Boolean(selection));
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {selection && <SelectAllHead selection={selection} />}
          <TableHead>Item</TableHead>
          <TableHead>Type</TableHead>
          {showDepartment && <TableHead>Department</TableHead>}
          {showSite && <TableHead>Site</TableHead>}
          <TableHead>Expires / due</TableHead>
          <TableHead>When</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.length === 0 && (
          <TableRow>
            <TableCell colSpan={cols} className="py-8 text-center text-muted-foreground">
              {emptyMessage}
            </TableCell>
          </TableRow>
        )}
        {items.map((item) => (
          <TableRow key={itemKey(item)}>
            {selection && (
              <SelectRowCell selection={selection} rowKey={itemKey(item)} label={item.title} />
            )}
            <TableCell>
              <Link to={pageFor(item)} className="font-medium text-foreground hover:underline">
                {item.title}
              </Link>
              {item.holder && <p className="text-xs text-muted-foreground">{item.holder}</p>}
            </TableCell>
            <TableCell className="text-muted-foreground">{KIND_LABELS[item.kind]}</TableCell>
            {showDepartment && (
              <TableCell className="text-muted-foreground">
                {DEPARTMENT_LABELS[item.department]}
              </TableCell>
            )}
            {showSite && (
              <TableCell className="text-muted-foreground">{item.projectName ?? "—"}</TableCell>
            )}
            <TableCell className="tabular-nums text-muted-foreground">{item.expiryDate}</TableCell>
            <TableCell
              className={`whitespace-nowrap ${item.daysLeft < 0 ? "font-semibold text-destructive" : "text-muted-foreground"}`}
            >
              {formatDaysLeft(item.daysLeft)}
            </TableCell>
            <TableCell>
              <StatusBadge status={item.status} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
