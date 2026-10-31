import { useMemo, useState } from "react";
import { StatusBadge, statusLabel } from "@/components/shared/StatusBadge";
import { ComplianceBar } from "@/components/shared/ComplianceBar";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { downloadReport, sheet, yesNo } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { useAction } from "@/lib/useAction";
import type { CertType } from "@/features/certification-types/api";
import {
  createCompanyCertificate,
  deleteCompanyCertificate,
  companyCertificateFileUrl,
  type CompanyCertificate,
} from "../api";

export function CompanyCertsTable({
  canEdit,
  records,
  certTypes,
}: {
  canEdit: boolean;
  records: CompanyCertificate[];
  certTypes: CertType[];
}) {
  const { run, isPending, error } = useAction("companyCertificates");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [form, setForm] = useState({
    certificationId: "",
    issueDate: "",
    customValidityMonths: "",
  });
  const [file, setFile] = useState<File | null>(null);

  const counts = useMemo(
    () => ({
      valid: records.filter((r) => r.status === "valid").length,
      expiringSoon: records.filter((r) => r.status === "expiring_soon").length,
      expired: records.filter((r) => r.status === "expired").length,
    }),
    [records]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => filter === "all" || r.status === filter)
      .filter((r) => !q || (r.certification?.name ?? "").toLowerCase().includes(q));
  }, [records, filter, search]);

  const selection = useRowSelection(filtered.map((r) => r.id));
  const keyOf = (r: CompanyCertificate) => r.id;

  function download() {
    return downloadReport("company certificates", [
      sheet("Company certificates", selection.rowsToExport(records, filtered, keyOf), [
        { header: "Certification", value: (r) => r.certification?.name, width: 28 },
        { header: "Issued", value: (r) => r.issueDate },
        { header: "Expires", value: (r) => r.expiryDate },
        { header: "Status", value: (r) => statusLabel(r.status) },
        { header: "File attached", value: (r) => yesNo(r.fileUrl) },
      ]),
    ]);
  }

  const selectedCertType = certTypes.find((ct) => String(ct.id) === form.certificationId);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const data = new FormData();
    data.set("certificationId", form.certificationId);
    data.set("issueDate", form.issueDate);
    if (form.customValidityMonths) data.set("customValidityMonths", form.customValidityMonths);
    if (file) data.set("file", file);
    run(
      () => createCompanyCertificate(data),
      () => {
        setForm({ certificationId: "", issueDate: "", customValidityMonths: "" });
        setFile(null);
      }
    );
  }

  function handleDelete(id: number) {
    if (!window.confirm("Delete this company certificate?")) return;
    run(() => deleteCompanyCertificate(id));
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Overall compliance</CardTitle>
          <CardDescription>
            {records.length} company certificate{records.length === 1 ? "" : "s"} tracked.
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
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>All company certificates</CardTitle>
          </div>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search by certification…"
              className="w-[200px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="valid">Valid</SelectItem>
                <SelectItem value="expiring_soon">Expiring soon</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
            <DownloadButton
              selectedCount={selection.selectedCount(records, keyOf)}
              totalCount={filtered.length}
              onDownload={download}
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {canEdit && (
            <form
              onSubmit={handleAdd}
              className="flex flex-wrap items-end gap-3 border-b border-border pb-4"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cc-type">Certification</Label>
                <Select
                  value={form.certificationId}
                  onValueChange={(v) => setForm({ ...form, certificationId: v })}
                >
                  <SelectTrigger id="cc-type" className="w-[180px]">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {certTypes.map((ct) => (
                      <SelectItem key={ct.id} value={String(ct.id)}>
                        {ct.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cc-issue">Issue date</Label>
                <Input
                  id="cc-issue"
                  type="date"
                  required
                  value={form.issueDate}
                  onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cc-validity">Custom validity (months)</Label>
                <Input
                  id="cc-validity"
                  type="number"
                  min={1}
                  className="w-[180px]"
                  placeholder={
                    selectedCertType ? `Default: ${selectedCertType.validityMonths}` : "Default"
                  }
                  value={form.customValidityMonths}
                  onChange={(e) => setForm({ ...form, customValidityMonths: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cc-file">Certificate file</Label>
                <Input
                  id="cc-file"
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <Button
                type="submit"
                disabled={!form.certificationId || !form.issueDate || isPending}
              >
                Add certificate
              </Button>
            </form>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <SelectAllHead selection={selection} className="border-l-4 border-l-transparent" />
                <TableHead>Certification</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
                {canEdit && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={canEdit ? 6 : 5}
                    className="py-8 text-center text-muted-foreground"
                  >
                    No company certificates match this filter.
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((r) => (
                <TableRow key={r.id}>
                  <SelectRowCell
                    selection={selection}
                    rowKey={r.id}
                    label={r.certification?.name ?? "certificate"}
                    className="border-l-4 border-l-transparent"
                  />
                  <TableCell className="font-medium text-foreground">
                    {r.certification?.name}
                    {r.fileUrl && (
                      <a
                        href={companyCertificateFileUrl(r.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-xs font-medium text-primary hover:underline"
                      >
                        View file
                      </a>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {r.issueDate}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {r.expiryDate}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={r.status} />
                  </TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="soft-destructive"
                        disabled={isPending}
                        onClick={() => handleDelete(r.id)}
                      >
                        Delete
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
