import { useState } from "react";
import { Link, useParams } from "react-router";
import { Printer } from "lucide-react";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  employeeCertificateFileUrl,
  useEmployeeCertificatesFor,
} from "@/features/employee-certificates/api";
import { errorMessage } from "@/lib/api";
import { revealNric, useEmployee, workPassLabel } from "./api";

const TYPE_LABELS = { office_staff: "Office staff", worker: "Worker" } as const;

// Masked by default. Showing the full value is recorded in the audit log
function NricFin({ employeeId, masked }: { employeeId: number; masked: string | null }) {
  const [full, setFull] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!masked) return <>—</>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono">{full ?? masked}</span>
      <button
        type="button"
        className="text-xs font-semibold text-primary hover:underline print:hidden"
        onClick={() =>
          full
            ? setFull(null)
            : revealNric(employeeId).then((r) => setFull(r.nricFin), (err) => setError(errorMessage(err)))
        }
      >
        {full ? "Hide" : "Reveal"}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-0.5 text-sm text-foreground">{children}</div>
    </div>
  );
}

// Everything about one employee (printable)
export function EmployeeProfilePage() {
  const id = Number(useParams().id);
  const employee = useEmployee(id);
  const certificates = useEmployeeCertificatesFor(id);
  const error = employee.error ?? certificates.error;

  if (error) return <LoadError error={error} />;
  if (!employee.data || !certificates.data) return <TableSkeleton rows={6} cols={4} />;

  const e = employee.data;
  const certs = [...certificates.data].sort((a, b) => b.expiryDate.localeCompare(a.expiryDate));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <Link to="/hr/employees" className="text-sm font-semibold text-primary hover:underline">
          ← Employees
        </Link>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer />
          Print / Save as PDF
        </Button>
      </div>

      <div className="hidden items-center justify-between border-b border-border pb-3 print:flex">
        <img
          src="/ong-teng-logo.png"
          alt="Ong Teng Chong Building Contractor"
          className="h-9 w-auto"
        />
        <p className="text-xs text-muted-foreground">
          Employee record · printed {new Date().toLocaleDateString("en-GB")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{e.name}</CardTitle>
          <CardDescription>{TYPE_LABELS[e.employeeType]}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Department">{e.department ?? "—"}</Field>
          <Field label="Email">{e.email ?? "—"}</Field>
          <Field label="Sites">
            {e.projects.length
              ? e.projects.map((p) => <div key={p.id}>{`${p.code} — ${p.name}`}</div>)
              : "Not on a site"}
          </Field>
          <Field label="Certificates">{certs.length}</Field>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Work pass</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <Field label="Type">{workPassLabel(e.workPassType)}</Field>
            <Field label="NRIC/FIN">
              <NricFin employeeId={e.id} masked={e.nricFin} />
            </Field>
            <Field label="NRIC/FIN expiry">{e.finExpiry ?? "—"}</Field>
            <Field label="Work permit no.">{e.workPassNumber ?? "—"}</Field>
            <Field label="Work permit expiry">{e.workPassExpiry ?? "—"}</Field>
            <Field label="Status">
              {e.workPassStatus ? <StatusBadge status={e.workPassStatus} /> : "—"}
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Passport</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <Field label="Passport no.">{e.passportNumber ?? "—"}</Field>
            <Field label="Nationality">{e.passportNationality ?? "—"}</Field>
            <Field label="Issued">{e.passportIssueDate ?? "—"}</Field>
            <Field label="Expires">{e.passportExpiry ?? "Not recorded"}</Field>
            <Field label="Status">
              {e.passportStatus ? <StatusBadge status={e.passportStatus} /> : "—"}
            </Field>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Certificates</CardTitle>
          <CardDescription>Newest expiry first, including expired records.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Certification</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {certs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    No certificates on file.
                  </TableCell>
                </TableRow>
              )}
              {certs.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium text-foreground">
                    {c.certification?.name}
                    {c.fileUrl && (
                      <a
                        href={employeeCertificateFileUrl(c.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-xs font-medium text-primary hover:underline print:hidden"
                      >
                        View file
                      </a>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {c.issueDate}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {c.expiryDate}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={c.status} />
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
