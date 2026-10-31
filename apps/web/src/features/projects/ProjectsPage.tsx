import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useEmployees } from "@/features/employees/api";
import { useProjects } from "./api";
import { ProjectsTable } from "./components/ProjectsTable";

export function ProjectsPage() {
  const projects = useProjects();
  const employees = useEmployees();
  const error = projects.error ?? employees.error;

  if (projects.data && employees.data) {
    return <ProjectsTable projects={projects.data} employees={employees.data} />;
  }
  return error ? <LoadError error={error} /> : <TableSkeleton rows={5} cols={6} />;
}
