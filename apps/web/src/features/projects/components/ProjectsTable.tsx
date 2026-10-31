import { Fragment, useState } from "react";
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
import { useAction } from "@/lib/useAction";
import { useRowSelection } from "@/lib/useRowSelection";
import { useSessionUser } from "@/features/auth/api";
import type { Employee } from "@/features/employees/api";
import {
  createProject,
  deleteProject,
  PROJECT_STATUS_LABELS,
  updateProject,
  type Project,
  type ProjectInput,
  type ProjectStatus,
} from "../api";
import { downloadProjectReport } from "../report";
import { ProjectWorkers } from "./ProjectWorkers";

const emptyForm: ProjectInput = {
  code: "",
  name: "",
  location: "",
  client: "",
  startDate: "",
  endDate: "",
  status: "active",
};

const statusVariant = { active: "success", on_hold: "warning", completed: "secondary" } as const;

export function ProjectsTable({
  projects,
  employees,
}: {
  projects: Project[];
  employees: Employee[];
}) {
  const user = useSessionUser();
  const selection = useRowSelection(projects.map((p) => p.id));
  const keyOf = (p: Project) => p.id;
  // Deleting a site unassigns its employees and equipment
  const { run, isPending, error, setError } = useAction("projects");
  const [form, setForm] = useState<ProjectInput>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [workersOpenId, setWorkersOpenId] = useState<number | null>(null);

  function startEdit(p: Project) {
    setEditingId(p.id);
    setError(null);
    setForm({
      code: p.code,
      name: p.name,
      location: p.location ?? "",
      client: p.client ?? "",
      startDate: p.startDate ?? "",
      endDate: p.endDate ?? "",
      status: p.status,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    run(() => (editingId ? updateProject(editingId, form) : createProject(form)), cancelEdit);
  }

  function handleDelete(p: Project) {
    if (
      !window.confirm(
        `Delete project ${p.code}? Its employees and equipment / machines will be unassigned.`
      )
    )
      return;
    run(() => deleteProject(p.id));
  }

  const field = (key: keyof ProjectInput) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Projects & sites</CardTitle>
          <CardDescription>
            Click Workers on a project to assign employees to that site. Tick projects and download
            a report of everything configured for them.
          </CardDescription>
        </div>
        <DownloadButton
          selectedCount={selection.selectedCount(projects, keyOf)}
          totalCount={projects.length}
          onDownload={() =>
            downloadProjectReport(selection.rowsToExport(projects, projects, keyOf), user.role)
          }
        />
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap items-end gap-3 border-b border-border pb-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-code">Code</Label>
            <Input
              id="proj-code"
              required
              className="w-[110px]"
              placeholder="P-2401"
              {...field("code")}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-name">Name</Label>
            <Input id="proj-name" required {...field("name")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-location">Location</Label>
            <Input id="proj-location" {...field("location")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-client">Client</Label>
            <Input id="proj-client" {...field("client")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-start">Start</Label>
            <Input id="proj-start" type="date" {...field("startDate")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-end">End</Label>
            <Input id="proj-end" type="date" {...field("endDate")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="proj-status">Status</Label>
            <Select
              value={form.status}
              onValueChange={(v) => setForm({ ...form, status: v as ProjectStatus })}
            >
              <SelectTrigger id="proj-status" className="w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={isPending}>
            {editingId ? "Save changes" : "Add project"}
          </Button>
          {editingId && (
            <Button type="button" variant="outline" onClick={cancelEdit}>
              Cancel
            </Button>
          )}
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Table>
          <TableHeader>
            <TableRow>
              <SelectAllHead selection={selection} />
              <TableHead>Project</TableHead>
              <TableHead>Location / client</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Workers</TableHead>
              <TableHead className="text-right">Non-compliant</TableHead>
              <TableHead className="text-right">Equipment / Machine</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                  No projects yet.
                </TableCell>
              </TableRow>
            )}
            {projects.map((p) => (
              <Fragment key={p.id}>
                <TableRow className={editingId === p.id ? "bg-accent/40" : undefined}>
                  <SelectRowCell selection={selection} rowKey={p.id} label={p.code} />
                  <TableCell>
                    <p className="font-medium text-foreground">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.code}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {[p.location, p.client].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {p.startDate ?? "—"} → {p.endDate ?? "ongoing"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant[p.status]}>
                      {PROJECT_STATUS_LABELS[p.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{p.headcount}</TableCell>
                  <TableCell className="text-right">
                    {p.nonCompliantCount > 0 ? (
                      <Badge variant="destructive">{p.nonCompliantCount}</Badge>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {p.equipmentCount}
                    {p.equipmentOverdueCount > 0 && (
                      <Badge variant="destructive" className="ml-2">
                        {p.equipmentOverdueCount} overdue
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap text-right">
                    <Button
                      size="sm"
                      variant={workersOpenId === p.id ? "default" : "soft"}
                      onClick={() => setWorkersOpenId(workersOpenId === p.id ? null : p.id)}
                    >
                      Workers
                    </Button>
                    <Button size="sm" variant="soft" onClick={() => startEdit(p)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="soft-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(p)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
                {workersOpenId === p.id && (
                  <TableRow>
                    <TableCell colSpan={9} className="bg-muted/30 p-0">
                      <ProjectWorkers project={p} employees={employees} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
