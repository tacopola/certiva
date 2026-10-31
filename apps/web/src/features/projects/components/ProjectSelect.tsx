import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Project } from "../api";

// Radix Select can't use "" as a value, so "no site" uses this
const NONE = "none";

// Site picker. value is a project id, or "" for none
export function ProjectSelect({
  id,
  projects,
  value,
  onChange,
  className = "w-[180px]",
}: {
  id?: string;
  projects: Pick<Project, "id" | "code" | "name">[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>No site</SelectItem>
        {projects.map((p) => (
          <SelectItem key={p.id} value={String(p.id)}>
            {p.code} — {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
