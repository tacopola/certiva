import { useMemo, useState } from "react";
import { ImportButton, ImportPanel } from "@/components/shared/ImportPanel";
import { EMPLOYEE_IMPORT_COLUMNS, importEmployees } from "../import";
import { EmployeeLink } from "@/components/shared/EmployeeLink";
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
import { statusLabel } from "@/components/shared/StatusBadge";
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { useAction } from "@/lib/useAction";
import { useRefresh } from "@/lib/useRefresh";
import {
  createEmployee,
  updateEmployee,
  deleteEmployee,
  workPassLabel,
  type Employee,
  type EmployeeType,
} from "../api";

const typeLabels: Record<EmployeeType, string> = {
  office_staff: "Office staff",
  worker: "Worker",
};

const emptyForm = {
  name: "",
  department: "",
  email: "",
  employeeType: "worker" as EmployeeType,
};

// Sites are assigned in Administrative > Projects & sites
export function EmployeesTable({ employees }: { employees: Employee[] }) {
  const refresh = useRefresh();
  const [importOpen, setImportOpen] = useState(false);
  // Deleting an employee also deletes their certificates and affects site counts
  const { run, isPending, error } = useAction("employees");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => emp.name.toLowerCase().includes(q));
  }, [employees, search]);

  const selection = useRowSelection(filtered.map((e) => e.id));
  const keyOf = (e: Employee) => e.id;

  function download() {
    const rows = selection.rowsToExport(employees, filtered, keyOf);
    return downloadReport("employees", [
      sheet("Employees", rows, [
        { header: "Name", value: (e) => e.name, width: 24 },
        { header: "Type", value: (e) => typeLabels[e.employeeType] },
        { header: "Department", value: (e) => e.department },
        { header: "Email", value: (e) => e.email, width: 26 },
        {
          header: "Work pass",
          value: (e) => workPassLabel(e.workPassType),
        },
        { header: "NRIC/FIN", value: (e) => e.nricFin },
        { header: "NRIC/FIN expiry", value: (e) => e.finExpiry, width: 16 },
        { header: "Work permit no.", value: (e) => e.workPassNumber, width: 16 },
        { header: "Work permit expiry", value: (e) => e.workPassExpiry, width: 18 },
        {
          header: "Pass status",
          value: (e) => (e.workPassStatus ? statusLabel(e.workPassStatus) : null),
        },
        { header: "Passport expiry", value: (e) => e.passportExpiry, width: 16 },
      ]),
    ]);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => createEmployee(form),
      () => setForm(emptyForm)
    );
  }

  function startEdit(emp: Employee) {
    setEditingId(emp.id);
    setEditForm({
      name: emp.name,
      department: emp.department ?? "",
      email: emp.email ?? "",
      employeeType: emp.employeeType,
    });
  }

  function handleSaveEdit(id: number) {
    run(
      () => updateEmployee(id, editForm),
      () => setEditingId(null)
    );
  }

  function handleDelete(id: number) {
    if (!window.confirm("Delete this employee? This also removes their certification records."))
      return;
    run(() => deleteEmployee(id));
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Employees</CardTitle>
          <CardDescription>{employees.length} tracked.</CardDescription>
        </div>
        <div className="flex items-center gap-3">
          <Input
            placeholder="Search by name…"
            className="w-[220px]"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <ImportButton onClick={() => setImportOpen(true)} />
          <DownloadButton
            selectedCount={selection.selectedCount(employees, keyOf)}
            totalCount={filtered.length}
            onDownload={download}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <ImportPanel
          open={importOpen}
          onClose={() => setImportOpen(false)}
          name="employees"
          columns={EMPLOYEE_IMPORT_COLUMNS}
          onImport={async (rows) => {
            const result = await importEmployees(rows);
            await refresh("employees");
            return result;
          }}
        />
        <form
          onSubmit={handleAdd}
          className="flex flex-wrap items-end gap-3 border-b border-border pb-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-name">Name</Label>
            <Input
              id="emp-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-type">Type</Label>
            <Select
              value={form.employeeType}
              onValueChange={(v) => setForm({ ...form, employeeType: v as EmployeeType })}
            >
              <SelectTrigger id="emp-type" className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="office_staff">Office staff</SelectItem>
                <SelectItem value="worker">Worker</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-dept">Department</Label>
            <Input
              id="emp-dept"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-email">Email</Label>
            <Input
              id="emp-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={isPending}>
            Add employee
          </Button>
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Table>
          <TableHeader>
            <TableRow>
              <SelectAllHead selection={selection} />
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Email</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {employees.length === 0 ? "No employees yet." : "No employees match your search."}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((emp) =>
              editingId === emp.id ? (
                <TableRow key={emp.id}>
                  <TableCell />
                  <TableCell>
                    <Input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Select
                      value={editForm.employeeType}
                      onValueChange={(v) =>
                        setEditForm({ ...editForm, employeeType: v as EmployeeType })
                      }
                    >
                      <SelectTrigger className="w-[140px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="office_staff">Office staff</SelectItem>
                        <SelectItem value="worker">Worker</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Input
                      value={editForm.department}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" disabled={isPending} onClick={() => handleSaveEdit(emp.id)}>
                      Save
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={emp.id}>
                  <SelectRowCell selection={selection} rowKey={emp.id} label={emp.name} />
                  <TableCell>
                    <EmployeeLink id={emp.id} name={emp.name} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {typeLabels[emp.employeeType]}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{emp.department ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{emp.email ?? "—"}</TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" variant="soft" onClick={() => startEdit(emp)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="soft-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(emp.id)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              )
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
