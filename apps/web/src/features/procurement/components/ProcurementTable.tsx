import { useMemo, useState } from "react";
import { AlertTriangle, ClipboardList, PackageCheck, Wallet } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { downloadReport, sheet, yesNo } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { useAction } from "@/lib/useAction";
import type { Project } from "@/features/projects/api";
import { ProjectSelect } from "@/features/projects/components/ProjectSelect";
import {
  CATEGORIES,
  createProcurementItem,
  deleteProcurementItem,
  formatMoney,
  STATUS_LABELS,
  updateProcurementItem,
  type ProcurementCategory,
  type ProcurementInput,
  type ProcurementItem,
  type ProcurementStatus,
} from "../api";

const statusVariant = {
  requested: "outline",
  approved: "secondary",
  ordered: "warning",
  delivered: "success",
  cancelled: "secondary",
} as const;

function emptyForm(category: ProcurementCategory): ProcurementInput {
  return {
    category,
    description: "",
    projectId: "",
    supplier: "",
    quantity: "",
    unit: "",
    unitPrice: "",
    poNumber: "",
    requiredBy: "",
    deliveredOn: "",
    status: "requested",
    notes: "",
  };
}

function StatusSelect({
  value,
  onChange,
  id,
  disabled,
}: {
  value: ProcurementStatus;
  onChange: (s: ProcurementStatus) => void;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(v as ProcurementStatus)}
      disabled={disabled}
    >
      <SelectTrigger id={id} className="w-[130px]" aria-label="Status">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(STATUS_LABELS).map(([value, label]) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// Purchases for one trade: request, approve, order, deliver
export function ProcurementTable({
  category,
  items,
  projects,
}: {
  category: ProcurementCategory;
  items: ProcurementItem[];
  projects: Project[];
}) {
  const { run, isPending, error, setError } = useAction("procurement");
  const [form, setForm] = useState(() => emptyForm(category));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("open");

  const open = items.filter((i) => i.status !== "delivered" && i.status !== "cancelled");
  const openValue = open.reduce((sum, i) => sum + (i.total ?? 0), 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((i) =>
        filter === "all"
          ? true
          : filter === "open"
            ? i.status !== "delivered" && i.status !== "cancelled"
            : filter === "late"
              ? i.late
              : i.status === filter
      )
      .filter((i) =>
        [i.description, i.supplier, i.poNumber, i.project?.code].some((v) =>
          (v ?? "").toLowerCase().includes(q)
        )
      );
  }, [items, search, filter]);

  const selection = useRowSelection(filtered.map((i) => i.id));
  const keyOf = (i: ProcurementItem) => i.id;

  function download() {
    return downloadReport(`${CATEGORIES[category].label} procurement`, [
      sheet(
        `${CATEGORIES[category].label} procurement`,
        selection.rowsToExport(items, filtered, keyOf),
        [
          { header: "Item", value: (i) => i.description, width: 28 },
          { header: "Supplier", value: (i) => i.supplier, width: 20 },
          {
            header: "Site",
            value: (i) => (i.project ? `${i.project.code} — ${i.project.name}` : null),
            width: 26,
          },
          { header: "Qty", value: (i) => i.quantity },
          { header: "Unit", value: (i) => i.unit },
          { header: "Unit price (S$)", value: (i) => i.unitPrice, width: 16 },
          { header: "Total (S$)", value: (i) => i.total },
          { header: "PO no.", value: (i) => i.poNumber },
          { header: "Required by", value: (i) => i.requiredBy },
          { header: "Status", value: (i) => STATUS_LABELS[i.status] },
          { header: "Delivered on", value: (i) => i.deliveredOn },
          { header: "Late", value: (i) => yesNo(i.late) },
          { header: "Notes", value: (i) => i.notes, width: 30 },
        ]
      ),
    ]);
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm(category));
  }

  function startEdit(i: ProcurementItem) {
    setEditingId(i.id);
    setError(null);
    setForm({
      category,
      description: i.description,
      projectId: i.projectId ? String(i.projectId) : "",
      supplier: i.supplier ?? "",
      quantity: String(i.quantity),
      unit: i.unit,
      unitPrice: i.unitPrice === null ? "" : String(i.unitPrice),
      poNumber: i.poNumber ?? "",
      requiredBy: i.requiredBy ?? "",
      deliveredOn: i.deliveredOn ?? "",
      status: i.status,
      notes: i.notes ?? "",
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => (editingId ? updateProcurementItem(editingId, form) : createProcurementItem(form)),
      resetForm
    );
  }

  const field = (key: keyof ProcurementInput) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open requests" value={open.length} icon={ClipboardList} />
        <StatCard
          label="Late deliveries"
          value={open.filter((i) => i.late).length}
          icon={AlertTriangle}
          tone={open.some((i) => i.late) ? "destructive" : "default"}
          hint="Past their required-by date"
        />
        <StatCard
          label="Delivered"
          value={items.filter((i) => i.status === "delivered").length}
          icon={PackageCheck}
          tone="success"
        />
        <StatCard
          label="Open value"
          value={formatMoney(openValue)}
          icon={Wallet}
          hint="Excl. GST"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {editingId ? "Update item" : `New ${CATEGORIES[category].label.toLowerCase()} request`}
          </CardTitle>
          <CardDescription>{CATEGORIES[category].examples}.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-description">Item / description</Label>
              <Input id="pr-description" required className="w-[240px]" {...field("description")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-site">Site</Label>
              <ProjectSelect
                id="pr-site"
                projects={projects}
                value={form.projectId}
                onChange={(projectId) => setForm({ ...form, projectId })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-supplier">Supplier</Label>
              <Input id="pr-supplier" {...field("supplier")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-qty">Qty</Label>
              <Input
                id="pr-qty"
                type="number"
                min="0.01"
                step="0.01"
                required
                className="w-[90px]"
                {...field("quantity")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-unit">Unit</Label>
              <Input
                id="pr-unit"
                required
                placeholder="m³, tonne, pcs"
                className="w-[110px]"
                {...field("unit")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-price">Unit price (S$)</Label>
              <Input
                id="pr-price"
                type="number"
                min="0"
                step="0.01"
                className="w-[120px]"
                {...field("unitPrice")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-po">PO no.</Label>
              <Input id="pr-po" className="w-[120px]" {...field("poNumber")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-required">Required by</Label>
              <Input id="pr-required" type="date" {...field("requiredBy")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-status">Status</Label>
              <StatusSelect
                id="pr-status"
                value={form.status}
                onChange={(status) => setForm({ ...form, status })}
              />
            </div>
            {form.status === "delivered" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pr-delivered">Delivered on</Label>
                <Input id="pr-delivered" type="date" {...field("deliveredOn")} />
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pr-notes">Notes</Label>
              <Input id="pr-notes" className="w-[200px]" {...field("notes")} />
            </div>
            <Button type="submit" disabled={isPending}>
              {editingId ? "Save changes" : "Add request"}
            </Button>
            {editingId && (
              <Button type="button" variant="outline" onClick={resetForm}>
                Cancel
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>{CATEGORIES[category].label} procurement</CardTitle>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search item, supplier, PO, site…"
              className="w-[230px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[150px]" aria-label="Filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="late">Late</SelectItem>
                <SelectItem value="all">All</SelectItem>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DownloadButton
              selectedCount={selection.selectedCount(items, keyOf)}
              totalCount={filtered.length}
              onDownload={download}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error && <p className="px-5 pb-4 text-sm text-destructive">{error}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <SelectAllHead selection={selection} />
                <TableHead>Item</TableHead>
                <TableHead>Site</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>PO no.</TableHead>
                <TableHead>Required by</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                    {items.length === 0 ? "No requests yet." : "No requests match this filter."}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((i) => (
                <TableRow key={i.id} className={editingId === i.id ? "bg-accent/40" : undefined}>
                  <SelectRowCell selection={selection} rowKey={i.id} label={i.description} />
                  <TableCell>
                    <p className="font-medium text-foreground">{i.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {i.supplier ?? "No supplier yet"}
                    </p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{i.project?.code ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {i.quantity} {i.unit}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {formatMoney(i.total)}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {i.poNumber ?? "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {i.requiredBy ?? "—"}
                    {i.late && (
                      <Badge variant="destructive" className="ml-2">
                        Late
                      </Badge>
                    )}
                    {i.status === "delivered" && i.deliveredOn && (
                      <p className="text-xs">Delivered {i.deliveredOn}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[i.status]}>{STATUS_LABELS[i.status]}</Badge>
                  </TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap text-right">
                    <Button size="sm" variant="soft" onClick={() => startEdit(i)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="soft-destructive"
                      disabled={isPending}
                      onClick={() => {
                        if (window.confirm(`Delete "${i.description}"?`))
                          run(() => deleteProcurementItem(i.id));
                      }}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
