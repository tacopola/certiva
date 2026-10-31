import { useState } from "react";
import { EmployeeLink } from "@/components/shared/EmployeeLink";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAction } from "@/lib/useAction";
import type { Employee } from "@/features/employees/api";
import { addWorker, removeWorker, type Project } from "../api";

const TYPE_LABELS = { office_staff: "Office staff", worker: "Worker" } as const;

// Workers on one project, with add and remove
export function ProjectWorkers({
  project,
  employees,
}: {
  project: Project;
  employees: Employee[];
}) {
  const { run, isPending, error } = useAction("projects");
  const [employeeId, setEmployeeId] = useState("");

  const isOnSite = (e: Employee) => e.projects.some((p) => p.id === project.id);
  const onSite = employees.filter(isOnSite);
  const others = employees.filter((e) => !isOnSite(e));

  return (
    <div className="space-y-3 px-6 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={employeeId} onValueChange={setEmployeeId}>
          <SelectTrigger className="w-[300px]" aria-label="Employee to assign">
            <SelectValue
              placeholder={others.length ? "Select employee to assign" : "No other employees"}
            />
          </SelectTrigger>
          <SelectContent>
            {others.map((e) => (
              <SelectItem key={e.id} value={String(e.id)}>
                {e.name}
                {e.projects.length ? ` (also at ${e.projects.map((p) => p.code).join(", ")})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          disabled={!employeeId || isPending}
          onClick={() =>
            run(
              () => addWorker(project.id, Number(employeeId)),
              () => setEmployeeId("")
            )
          }
        >
          Assign to {project.code}
        </Button>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </div>
      {onSite.length === 0 ? (
        <p className="text-sm text-muted-foreground">No workers deployed to this site yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border bg-card">
          {onSite.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
              <div className="min-w-0">
                <EmployeeLink id={e.id} name={e.name} />
                <span className="ml-2 text-xs text-muted-foreground">
                  {TYPE_LABELS[e.employeeType]}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {e.workPassStatus && <StatusBadge status={e.workPassStatus} />}
                <Button
                  size="sm"
                  variant="soft-destructive"
                  disabled={isPending}
                  onClick={() => run(() => removeWorker(project.id, e.id))}
                >
                  Remove from site
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
