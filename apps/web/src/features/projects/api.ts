import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";

export type ProjectStatus = "active" | "on_hold" | "completed";

export interface Project {
  id: number;
  code: string;
  name: string;
  location: string | null;
  client: string | null;
  startDate: string | null;
  endDate: string | null;
  status: ProjectStatus;
  headcount: number;
  nonCompliantCount: number;
  equipmentCount: number;
  equipmentOverdueCount: number;
}

export interface ProjectInput {
  code: string;
  name: string;
  // Blank clears these
  location: string;
  client: string;
  startDate: string;
  endDate: string;
  status: ProjectStatus;
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
};

export const projectsKey = ["projects"] as const;

export function useProjects() {
  return useQuery({ queryKey: projectsKey, queryFn: () => api<Project[]>("/projects") });
}

export function createProject(input: ProjectInput) {
  return api<Project>("/projects", { method: "POST", body: input });
}

export function updateProject(id: number, input: ProjectInput) {
  return api<Project>(`/projects/${id}`, { method: "PATCH", body: input });
}

export function deleteProject(id: number) {
  return api(`/projects/${id}`, { method: "DELETE" });
}

// Add an employee to a project
export function addWorker(projectId: number, employeeId: number) {
  return api(`/projects/${projectId}/employees`, { method: "POST", body: { employeeId } });
}

export function removeWorker(projectId: number, employeeId: number) {
  return api(`/projects/${projectId}/employees/${employeeId}`, { method: "DELETE" });
}
