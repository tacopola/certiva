import { useState } from "react";
import { Link } from "react-router";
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
import { useAction } from "@/lib/useAction";
import {
  cleanWorkPass,
  updateWorkPass,
  WORK_PASS_LABELS,
  type Employee,
  type WorkPassType,
} from "../api";

const empty = {
  employeeId: "",
  workPassType: "" as WorkPassType | "",
  nricFin: "",
  finExpiry: "",
  workPassNumber: "",
  workPassExpiry: "",
};

// Add or renew a work pass. Picking the employee loads their current pass
export function RecordWorkPassForm({ employees }: { employees: Employee[] }) {
  const { run, isPending, error } = useAction("employees");
  const [form, setForm] = useState(empty);
  const [notice, setNotice] = useState<string | null>(null);

  function pickEmployee(employeeId: string) {
    const e = employees.find((x) => String(x.id) === employeeId);
    setForm({
      employeeId,
      workPassType: e?.workPassType ?? "",
      nricFin: e?.nricFin ?? "",
      finExpiry: e?.finExpiry ?? "",
      workPassNumber: e?.workPassNumber ?? "",
      workPassExpiry: e?.workPassExpiry ?? "",
    });
    setNotice(null);
  }

  const isLocal = form.workPassType === "local";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const { employeeId, ...entered } = form;
    const name = employees.find((x) => String(x.id) === employeeId)?.name;
    run(
      () => updateWorkPass(Number(employeeId), cleanWorkPass(entered)),
      () => {
        setForm(empty);
        setNotice(`Work pass saved for ${name}.`);
      }
    );
  }

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Record a work pass</CardTitle>
        <CardDescription>
          Choose the employee, then enter their NRIC/FIN and Work Permit / S Pass / E Pass details.
          For Singapore citizens and PRs choose Local and enter the NRIC only. To renew, choose the
          employee and change the expiry dates.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {employees.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No employees yet —{" "}
            <Link to="/hr/employees" className="font-semibold text-primary hover:underline">
              add employees
            </Link>{" "}
            first.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-employee">Employee</Label>
              <Select value={form.employeeId} onValueChange={pickEmployee}>
                <SelectTrigger id="wp-employee" className="w-[220px]">
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={String(e.id)}>
                      {e.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-type">Pass type</Label>
              <Select
                value={form.workPassType}
                onValueChange={(v) => setForm({ ...form, workPassType: v as WorkPassType })}
              >
                <SelectTrigger id="wp-type" className="w-[180px]">
                  <SelectValue placeholder="Select pass type" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(WORK_PASS_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-nric">NRIC/FIN</Label>
              <Input
                id="wp-nric"
                className="w-[130px]"
                value={form.nricFin}
                onChange={(e) => setForm({ ...form, nricFin: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-fin-expiry">NRIC/FIN expiry</Label>
              <Input
                id="wp-fin-expiry"
                type="date"
                disabled={isLocal}
                value={form.finExpiry}
                onChange={(e) => setForm({ ...form, finExpiry: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-number">Work permit no.</Label>
              <Input
                id="wp-number"
                className="w-[150px]"
                disabled={isLocal}
                value={form.workPassNumber}
                onChange={(e) => setForm({ ...form, workPassNumber: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wp-expiry">Work permit expiry</Label>
              <Input
                id="wp-expiry"
                type="date"
                required={!isLocal}
                disabled={isLocal}
                value={form.workPassExpiry}
                onChange={(e) => setForm({ ...form, workPassExpiry: e.target.value })}
              />
            </div>
            <Button type="submit" disabled={isPending || !form.employeeId || !form.workPassType}>
              Save work pass
            </Button>
          </form>
        )}
        {notice && <p className="text-sm text-success">{notice}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
