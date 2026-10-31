import { Fragment, useMemo, useState } from "react";
import { ImportButton, ImportPanel } from "@/components/shared/ImportPanel";
import { CERTIFICATE_IMPORT_COLUMNS, importCertificates } from "../import";
import { EmployeeLink } from "@/components/shared/EmployeeLink";
import { ChevronDown, ChevronRight } from "lucide-react";
import { StatusBadge, statusLabel, type CertStatus } from "@/components/shared/StatusBadge";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { downloadReport, sheet, yesNo } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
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
import { useAction } from "@/lib/useAction";
import { useRefresh } from "@/lib/useRefresh";
import type { CertType } from "@/features/certification-types/api";
import type { Employee } from "@/features/employees/api";
import {
  createEmployeeCertificate,
  deleteEmployeeCertificate,
  employeeCertificateFileUrl,
  type EmployeeCertificate,
} from "../api";

interface CertEntry {
  certificationId: string;
  issueDate: string;
  customValidityMonths: string;
  file: File | null;
}

function emptyEntry(): CertEntry {
  return { certificationId: "", issueDate: "", customValidityMonths: "", file: null };
}

export function EmployeeCertsTable({
  title,
  canEdit,
  employees,
  records,
  certTypes,
}: {
  title: string;
  canEdit: boolean;
  employees: Employee[];
  records: EmployeeCertificate[];
  certTypes: CertType[];
}) {
  const refresh = useRefresh();
  const [importOpen, setImportOpen] = useState(false);
  const { run, isPending, error } = useAction("employeeCertificates");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [employeeId, setEmployeeId] = useState("");
  const [entries, setEntries] = useState<CertEntry[]>([emptyEntry()]);

  const groups = useMemo(() => {
    const byEmployee = new Map<number, EmployeeCertificate[]>();
    for (const r of records) {
      if (!byEmployee.has(r.employeeId)) byEmployee.set(r.employeeId, []);
      byEmployee.get(r.employeeId)!.push(r);
    }

    const q = search.trim().toLowerCase();

    return employees
      .map((employee) => {
        const empRecords = byEmployee.get(employee.id) ?? [];
        const worst: CertStatus | null = empRecords.some((r) => r.status === "expired")
          ? "expired"
          : empRecords.some((r) => r.status === "expiring_soon")
            ? "expiring_soon"
            : empRecords.length > 0
              ? "valid"
              : null;
        return { employee, records: empRecords, worst };
      })
      .filter((g) => !q || g.employee.name.toLowerCase().includes(q))
      .filter((g) => statusFilter === "all" || g.worst === statusFilter);
  }, [employees, records, search, statusFilter]);

  const selection = useRowSelection(groups.map((g) => g.employee.id));
  const keyOf = (e: Employee) => e.id;

  // Selected employees (or everyone shown) with their certificates
  function download() {
    const people = selection.rowsToExport(
      employees,
      groups.map((g) => g.employee),
      keyOf
    );
    const ids = new Set(people.map((e) => e.id));
    const nameOf = new Map(people.map((e) => [e.id, e.name]));
    const certs = records.filter((r) => ids.has(r.employeeId));
    const worstOf = (id: number) => groups.find((g) => g.employee.id === id)?.worst ?? null;
    return downloadReport(title, [
      sheet("Employees", people, [
        { header: "Employee", value: (e) => e.name, width: 24 },
        { header: "Department", value: (e) => e.department },
        { header: "Certificates", value: (e) => certs.filter((c) => c.employeeId === e.id).length },
        {
          header: "Overall status",
          value: (e) => {
            const w = worstOf(e.id);
            return w ? statusLabel(w) : "No certificates";
          },
          width: 16,
        },
      ]),
      sheet("Certificates", certs, [
        { header: "Employee", value: (c) => nameOf.get(c.employeeId), width: 24 },
        { header: "Certification", value: (c) => c.certification?.name, width: 24 },
        { header: "Issued", value: (c) => c.issueDate },
        { header: "Expires", value: (c) => c.expiryDate },
        { header: "Status", value: (c) => statusLabel(c.status) },
        { header: "File attached", value: (c) => yesNo(c.fileUrl) },
      ]),
    ]);
  }

  const counts = useMemo(
    () => ({
      valid: records.filter((r) => r.status === "valid").length,
      expiringSoon: records.filter((r) => r.status === "expiring_soon").length,
      expired: records.filter((r) => r.status === "expired").length,
    }),
    [records]
  );

  function addEntryRow() {
    setEntries([...entries, emptyEntry()]);
  }
  function removeEntryRow(i: number) {
    setEntries(entries.filter((_, idx) => idx !== i));
  }
  function updateEntry(i: number, patch: Partial<CertEntry>) {
    setEntries(entries.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  }

  function handleSubmitAll(e: React.FormEvent) {
    e.preventDefault();
    run(
      async () => {
        for (const entry of entries) {
          if (!entry.certificationId || !entry.issueDate) continue;
          const data = new FormData();
          data.set("employeeId", employeeId);
          data.set("certificationId", entry.certificationId);
          data.set("issueDate", entry.issueDate);
          if (entry.customValidityMonths)
            data.set("customValidityMonths", entry.customValidityMonths);
          if (entry.file) data.set("file", entry.file);
          await createEmployeeCertificate(data);
        }
      },
      () => {
        setEmployeeId("");
        setEntries([emptyEntry()]);
      }
    );
  }

  function handleDeleteRecord(id: number) {
    if (!window.confirm("Delete this certification record?")) return;
    run(() => deleteEmployeeCertificate(id));
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Overall compliance</CardTitle>
          <CardDescription>
            {counts.valid + counts.expiringSoon + counts.expired} certification record
            {counts.valid + counts.expiringSoon + counts.expired === 1 ? "" : "s"} tracked.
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

      {canEdit && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Add certificates</CardTitle>
            <CardDescription>
              Pick one employee, then add as many certificates as needed in a single submission.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmitAll} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bulk-employee">Employee</Label>
                <Select value={employeeId} onValueChange={setEmployeeId}>
                  <SelectTrigger id="bulk-employee" className="w-[220px]">
                    <SelectValue placeholder="Select employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={String(emp.id)}>
                        {emp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                {entries.map((entry, i) => {
                  const selectedType = certTypes.find(
                    (ct) => String(ct.id) === entry.certificationId
                  );
                  return (
                    <div
                      key={i}
                      className="flex flex-wrap items-end gap-3 rounded-md border border-border p-3"
                    >
                      <div className="flex flex-col gap-1.5">
                        <Label>Certification</Label>
                        <Select
                          value={entry.certificationId}
                          onValueChange={(v) => updateEntry(i, { certificationId: v })}
                        >
                          <SelectTrigger className="w-[170px]">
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
                        <Label>Issue date</Label>
                        <Input
                          type="date"
                          value={entry.issueDate}
                          onChange={(e) => updateEntry(i, { issueDate: e.target.value })}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label>Custom validity (months)</Label>
                        <Input
                          type="number"
                          min={1}
                          className="w-[160px]"
                          placeholder={
                            selectedType ? `Default: ${selectedType.validityMonths}` : "Default"
                          }
                          value={entry.customValidityMonths}
                          onChange={(e) => updateEntry(i, { customValidityMonths: e.target.value })}
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label>Certificate file</Label>
                        <Input
                          type="file"
                          onChange={(e) => updateEntry(i, { file: e.target.files?.[0] ?? null })}
                        />
                      </div>
                      {entries.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="soft-destructive"
                          onClick={() => removeEntryRow(i)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <Button type="button" variant="outline" size="sm" onClick={addEntryRow}>
                  + Add another certificate
                </Button>
                <Button
                  type="submit"
                  disabled={
                    !employeeId ||
                    isPending ||
                    !entries.some((e) => e.certificationId && e.issueDate)
                  }
                >
                  {isPending ? "Saving…" : "Save all certificates"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{employees.length} employees.</CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search by name…"
              className="w-[200px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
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
            <ImportButton onClick={() => setImportOpen(true)} />
            <DownloadButton
              selectedCount={selection.selectedCount(employees, keyOf)}
              totalCount={groups.length}
              onDownload={download}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ImportPanel
            open={importOpen}
            onClose={() => setImportOpen(false)}
            className="mx-5 mb-4"
            name="certificates"
            columns={CERTIFICATE_IMPORT_COLUMNS}
            onImport={async (rows) => {
              const result = await importCertificates(rows);
              await refresh("employeeCertificates");
              return result;
            }}
          />
          {error && <p className="px-5 pb-4 text-sm text-destructive">{error}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <SelectAllHead selection={selection} className="border-l-4 border-l-transparent" />
                <TableHead className="w-8"></TableHead>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Certificates</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    No employees match this filter.
                  </TableCell>
                </TableRow>
              )}
              {groups.map((g) => (
                <Fragment key={g.employee.id}>
                  <TableRow
                    className="cursor-pointer"
                    onClick={() =>
                      setExpandedId(expandedId === g.employee.id ? null : g.employee.id)
                    }
                  >
                    <SelectRowCell
                      selection={selection}
                      rowKey={g.employee.id}
                      label={g.employee.name}
                      className="border-l-4 border-l-transparent"
                    />
                    <TableCell>
                      {expandedId === g.employee.id ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell>
                      <EmployeeLink id={g.employee.id} name={g.employee.name} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {g.employee.department ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {g.records.length} certificate{g.records.length === 1 ? "" : "s"}
                    </TableCell>
                    <TableCell>{g.worst ? <StatusBadge status={g.worst} /> : "—"}</TableCell>
                  </TableRow>
                  {expandedId === g.employee.id && (
                    <TableRow key={`${g.employee.id}-detail`}>
                      <TableCell colSpan={6} className="bg-muted/30 p-0">
                        {g.records.length === 0 ? (
                          <p className="px-8 py-4 text-sm text-muted-foreground">
                            No certificates on file for {g.employee.name} yet.
                          </p>
                        ) : (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="pl-8">Certification</TableHead>
                                <TableHead>Issued</TableHead>
                                <TableHead>Expires</TableHead>
                                <TableHead>Status</TableHead>
                                {canEdit && <TableHead className="text-right">Actions</TableHead>}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {g.records.map((r) => (
                                <TableRow key={r.id}>
                                  <TableCell className="pl-8 font-medium text-foreground">
                                    {r.certification?.name}
                                    {r.fileUrl && (
                                      <a
                                        href={employeeCertificateFileUrl(r.id)}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => e.stopPropagation()}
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
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteRecord(r.id);
                                        }}
                                      >
                                        Delete
                                      </Button>
                                    </TableCell>
                                  )}
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
