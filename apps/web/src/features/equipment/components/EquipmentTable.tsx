import { useMemo, useRef, useState } from "react";
import { ImportButton, ImportPanel } from "@/components/shared/ImportPanel";
import { EQUIPMENT_IMPORT_COLUMNS, importEquipment } from "../import";
import { ComplianceBar } from "@/components/shared/ComplianceBar";
import { StatusBadge, statusLabel } from "@/components/shared/StatusBadge";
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
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { useAction } from "@/lib/useAction";
import { useRefresh } from "@/lib/useRefresh";
import type { Project } from "@/features/projects/api";
import { ProjectSelect } from "@/features/projects/components/ProjectSelect";
import {
  CATEGORY_LABELS,
  createEquipment,
  deleteEquipment,
  equipmentFileUrl,
  updateEquipment,
  type Equipment,
  type EquipmentCategory,
} from "../api";

const emptyForm = {
  name: "",
  category: "lifting" as EquipmentCategory,
  identifier: "",
  projectId: "",
  lastInspectionDate: "",
  nextInspectionDate: "",
  notes: "",
};

export function EquipmentTable({
  equipment,
  projects,
}: {
  equipment: Equipment[];
  projects: Project[];
}) {
  const refresh = useRefresh();
  const [importOpen, setImportOpen] = useState(false);
  const { run, isPending, error, setError } = useAction("equipment");
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const counts = {
    valid: equipment.filter((e) => e.status === "valid").length,
    expiringSoon: equipment.filter((e) => e.status === "expiring_soon").length,
    expired: equipment.filter((e) => e.status === "expired").length,
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment
      .filter((e) => filter === "all" || e.status === filter)
      .filter(
        (e) =>
          !q || e.name.toLowerCase().includes(q) || (e.identifier ?? "").toLowerCase().includes(q)
      );
  }, [equipment, search, filter]);

  const selection = useRowSelection(filtered.map((e) => e.id));
  const keyOf = (e: Equipment) => e.id;

  function download() {
    return downloadReport("equipment - machine", [
      sheet("Equipment - Machine", selection.rowsToExport(equipment, filtered, keyOf), [
        { header: "Name", value: (e) => e.name, width: 24 },
        { header: "Serial / reg. no.", value: (e) => e.identifier, width: 18 },
        { header: "Category", value: (e) => CATEGORY_LABELS[e.category], width: 30 },
        {
          header: "Site",
          value: (e) => (e.project ? `${e.project.code} — ${e.project.name}` : null),
          width: 28,
        },
        { header: "Last inspected", value: (e) => e.lastInspectionDate },
        { header: "Next inspection due", value: (e) => e.nextInspectionDate, width: 20 },
        { header: "Status", value: (e) => statusLabel(e.status) },
        {
          header: "Certificate attached",
          value: (e) => (e.inspectionFileUrl ? "Yes" : "No"),
          width: 20,
        },
        { header: "Notes", value: (e) => e.notes, width: 30 },
      ]),
    ]);
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setFile(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function startEdit(e: Equipment) {
    setEditingId(e.id);
    setError(null);
    setForm({
      name: e.name,
      category: e.category,
      identifier: e.identifier ?? "",
      projectId: e.projectId ? String(e.projectId) : "",
      lastInspectionDate: e.lastInspectionDate ?? "",
      nextInspectionDate: e.nextInspectionDate,
      notes: e.notes ?? "",
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = new FormData();
    for (const [key, value] of Object.entries(form)) data.set(key, value);
    if (file) data.set("file", file);
    run(() => (editingId ? updateEquipment(editingId, data) : createEquipment(data)), resetForm);
  }

  function handleDelete(e: Equipment) {
    if (!window.confirm(`Delete ${e.name}?`)) return;
    run(() => deleteEquipment(e.id));
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Inspection status</CardTitle>
          <CardDescription>
            {equipment.length} equipment / machine{equipment.length === 1 ? "" : "s"} tracked.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ComplianceBar
            valid={counts.valid}
            expiringSoon={counts.expiringSoon}
            expired={counts.expired}
          />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>
            {editingId
              ? "Update equipment / machine — record inspection"
              : "Add equipment / machine"}
          </CardTitle>
          <CardDescription>
            After an inspection, set the new dates and attach the inspection certificate.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-name">Name</Label>
              <Input
                id="eq-name"
                required
                placeholder="Tower crane"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-category">Category</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v as EquipmentCategory })}
              >
                <SelectTrigger id="eq-category" className="w-[230px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-identifier">Serial / reg. no.</Label>
              <Input
                id="eq-identifier"
                className="w-[140px]"
                value={form.identifier}
                onChange={(e) => setForm({ ...form, identifier: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-site">Site</Label>
              <ProjectSelect
                id="eq-site"
                projects={projects}
                value={form.projectId}
                onChange={(projectId) => setForm({ ...form, projectId })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-last">Last inspected</Label>
              <Input
                id="eq-last"
                type="date"
                value={form.lastInspectionDate}
                onChange={(e) => setForm({ ...form, lastInspectionDate: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-next">Next inspection due</Label>
              <Input
                id="eq-next"
                type="date"
                required
                value={form.nextInspectionDate}
                onChange={(e) => setForm({ ...form, nextInspectionDate: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-file">Inspection certificate</Label>
              <Input
                id="eq-file"
                ref={fileInput}
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="eq-notes">Notes</Label>
              <Input
                id="eq-notes"
                className="w-[220px]"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <Button type="submit" disabled={isPending}>
              {editingId ? "Save changes" : "Add equipment / machine"}
            </Button>
            {editingId && (
              <Button type="button" variant="outline" onClick={resetForm}>
                Cancel
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>Equipment / Machine</CardTitle>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search name or serial…"
              className="w-[200px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="valid">Valid</SelectItem>
                <SelectItem value="expiring_soon">Due soon</SelectItem>
                <SelectItem value="expired">Overdue</SelectItem>
              </SelectContent>
            </Select>
            <ImportButton onClick={() => setImportOpen(true)} />
            <DownloadButton
              selectedCount={selection.selectedCount(equipment, keyOf)}
              totalCount={filtered.length}
              onDownload={download}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ImportPanel
            open={importOpen}
            onClose={() => setImportOpen(false)}
            className="mx-5 mb-4"
            name="equipment / machines"
            columns={EQUIPMENT_IMPORT_COLUMNS}
            onImport={async (rows) => {
              const result = await importEquipment(rows);
              await refresh("equipment");
              return result;
            }}
          />
          {error && <p className="px-5 pb-4 text-sm text-destructive">{error}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <SelectAllHead selection={selection} />
                <TableHead>Equipment / Machine</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Site</TableHead>
                <TableHead>Last inspected</TableHead>
                <TableHead>Next due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    {equipment.length === 0
                      ? "No equipment / machines yet."
                      : "No equipment / machines match this filter."}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((e) => (
                <TableRow key={e.id} className={editingId === e.id ? "bg-accent/40" : undefined}>
                  <SelectRowCell selection={selection} rowKey={e.id} label={e.name} />
                  <TableCell>
                    <p className="font-medium text-foreground">
                      {e.name}
                      {e.inspectionFileUrl && (
                        <a
                          href={equipmentFileUrl(e.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 text-xs font-medium text-primary hover:underline"
                        >
                          View certificate
                        </a>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">{e.identifier ?? "—"}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {CATEGORY_LABELS[e.category].split(" (")[0]}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{e.project?.code ?? "—"}</TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {e.lastInspectionDate ?? "—"}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {e.nextInspectionDate}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={e.status} />
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" variant="soft" onClick={() => startEdit(e)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="soft-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(e)}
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
    </>
  );
}
