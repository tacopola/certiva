import { foreignKey, index, integer, pgTable, primaryKey, timestamp } from "drizzle-orm/pg-core";
import { employees } from "./employees";
import { projects } from "./projects";
import { tenantIdColumn } from "./tenants";

// Which employees are on which projects (one person can be on several)
export const employeeProjects = pgTable(
  "employee_projects",
  {
    tenantId: tenantIdColumn(),
    employeeId: integer("employee_id").notNull(),
    projectId: integer("project_id").notNull(),
    assignedAt: timestamp("assigned_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.projectId] }),
    index("employee_projects_project_id_idx").on(t.projectId),
    index("employee_projects_tenant_id_idx").on(t.tenantId),
    // Composite keys: a row can only point at rows of its own tenant
    foreignKey({
      name: "employee_projects_employee_fk",
      columns: [t.tenantId, t.employeeId],
      foreignColumns: [employees.tenantId, employees.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "employee_projects_project_fk",
      columns: [t.tenantId, t.projectId],
      foreignColumns: [projects.tenantId, projects.id],
    }).onDelete("cascade"),
  ]
);
