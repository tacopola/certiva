import { index, integer, pgTable, primaryKey, timestamp } from "drizzle-orm/pg-core";
import { employees } from "./employees";
import { projects } from "./projects";

// Which employees are on which projects (one person can be on several)
export const employeeProjects = pgTable(
  "employee_projects",
  {
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    assignedAt: timestamp("assigned_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.projectId] }),
    index("employee_projects_project_id_idx").on(t.projectId),
  ]
);
