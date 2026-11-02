import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";

// Teams only decide who gets reminders; roles decide what people can do
export interface Team {
  id: number;
  name: string;
  memberCount: number;
}

export const teamsKey = ["teams"] as const;

export function useTeams() {
  return useQuery({ queryKey: teamsKey, queryFn: () => api<Team[]>("/teams") });
}

export const createTeam = (name: string) => api<Team>("/teams", { method: "POST", body: { name } });

export const renameTeam = (id: number, name: string) =>
  api<Team>(`/teams/${id}`, { method: "PATCH", body: { name } });

export const deleteTeam = (id: number) => api(`/teams/${id}`, { method: "DELETE" });
