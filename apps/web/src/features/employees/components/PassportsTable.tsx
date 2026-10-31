import { useMemo, useState } from "react";
import { EmployeeLink } from "@/components/shared/EmployeeLink";
import { ComplianceBar } from "@/components/shared/ComplianceBar";
import { StatusBadge, statusLabel } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { updatePassport, type Employee, type PassportInput } from "../api";

const emptyForm: PassportInput = {
  passportNumber: "",
  passportNationality: "",
  passportIssueDate: "",
  passportExpiry: "",
};

// Passports for all employees. Edit a row to add or renew
export function PassportsTable({ employees }: { employees: Employee[] }) {
  const { run, isPending, error } = useAction("employees");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);

  const recorded = employees.filter((e) => e.passportExpiry);
  const counts = {
    valid: recorded.filter((e) => e.passportStatus === "valid").length,
    expiringSoon: recorded.filter((e) => e.passportStatus === "expiring_soon").length,
    expired: recorded.filter((e) => e.passportStatus === "expired").length,
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) =>
        [e.name, e.passportNumber, e.passportNationality].some((v) =>
          (v ?? "").toLowerCase().includes(q)
        )
      )
      .filter((e) =>
        filter === "all"
          ? true
          : filter === "none"
            ? !e.passportExpiry
            : e.passportStatus === filter
      )
      .sort((a, b) => (a.passportExpiry ?? "9999").localeCompare(b.passportExpiry ?? "9999"));
  }, [employees, search, filter]);

  const selection = useRowSelection(filtered.map((e) => e.id));
  const keyOf = (e: Employee) => e.id;

  function download() {
    const rows = selection.rowsToExport(employees, filtered, keyOf);
    return downloadReport("passports", [
      sheet("Passports", rows, [
        { header: "Employee", value: (e) => e.name, width: 24 },
        { header: "Type", value: (e) => (e.employeeType === "worker" ? "Worker" : "Office staff") },
        { header: "Passport no.", value: (e) => e.passportNumber, width: 16 },
        { header: "Nationality", value: (e) => e.passportNationality, width: 16 },
        { header: "Issued", value: (e) => e.passportIssueDate },
        { header: "Expires", value: (e) => e.passportExpiry },
        {
          header: "Status",
          value: (e) => (e.passportStatus ? statusLabel(e.passportStatus) : null),
        },
      ]),
    ]);
  }

  function startEdit(e: Employee) {
    setEditingId(e.id);
    setForm({
      passportNumber: e.passportNumber ?? "",
      passportNationality: e.passportNationality ?? "",
      passportIssueDate: e.passportIssueDate ?? "",
      passportExpiry: e.passportExpiry ?? "",
    });
  }

  function handleSave(id: number) {
    run(
      () => updatePassport(id, form),
      () => setEditingId(null)
    );
  }

  const field = (key: keyof PassportInput, label: string, type = "text") => (
    <Input
      aria-label={label}
      type={type}
      className={type === "text" ? "w-[130px]" : undefined}
      value={form[key]}
      onChange={(ev) => setForm({ ...form, [key]: ev.target.value })}
    />
  );

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Passport validity</CardTitle>
          <CardDescription>
            {recorded.length} of {employees.length} employees have a passport recorded.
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
            <CardTitle>Passports</CardTitle>
            <CardDescription>
              Use Edit on a row to record or renew a passport. Reminders go out before expiry.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search name, passport no.…"
              className="w-[220px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All employees</SelectItem>
                <SelectItem value="valid">Valid</SelectItem>
                <SelectItem value="expiring_soon">Expiring soon</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="none">Not recorded</SelectItem>
              </SelectContent>
            </Select>
            <DownloadButton
              selectedCount={selection.selectedCount(employees, keyOf)}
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
                <TableHead>Employee</TableHead>
                <TableHead>Passport no.</TableHead>
                <TableHead>Nationality</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    No employees match this filter.
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((e) =>
                editingId === e.id ? (
                  <TableRow key={e.id}>
                    <TableCell />
                    <TableCell className="font-medium text-foreground">{e.name}</TableCell>
                    <TableCell>{field("passportNumber", "Passport number")}</TableCell>
                    <TableCell>{field("passportNationality", "Nationality")}</TableCell>
                    <TableCell>{field("passportIssueDate", "Issue date", "date")}</TableCell>
                    <TableCell>{field("passportExpiry", "Expiry date", "date")}</TableCell>
                    <TableCell />
                    <TableCell className="space-x-2 text-right">
                      <Button size="sm" disabled={isPending} onClick={() => handleSave(e.id)}>
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={e.id}>
                    <SelectRowCell selection={selection} rowKey={e.id} label={e.name} />
                    <TableCell>
                      <EmployeeLink id={e.id} name={e.name} />
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {e.passportNumber ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {e.passportNationality ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {e.passportIssueDate ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {e.passportExpiry ?? "—"}
                    </TableCell>
                    <TableCell>
                      {e.passportStatus ? <StatusBadge status={e.passportStatus} /> : "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="soft" onClick={() => startEdit(e)}>
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
