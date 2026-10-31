import { eq, db } from "@certiva/db";
import { employees } from "@certiva/db/schema";
import type { EmployeeType } from "./employee.schema";

type NewEmployee = typeof employees.$inferInsert;

// Include each employee's projects
const withProjects = {
  projectLinks: {
    columns: {},
    with: { project: { columns: { id: true, code: true, name: true } } },
  },
} as const;

export function list(filter: { type?: EmployeeType } = {}) {
  return db.query.employees.findMany({
    where: filter.type ? eq(employees.employeeType, filter.type) : undefined,
    with: withProjects,
    orderBy: employees.id,
  });
}

// One employee with their projects (profile page)
export function findWithProjects(id: number) {
  return db.query.employees.findFirst({ where: eq(employees.id, id), with: withProjects });
}

export async function findById(id: number) {
  const [row] = await db.select().from(employees).where(eq(employees.id, id));
  return row;
}

// One insert, so it's all or nothing
export function createMany(values: NewEmployee[]) {
  return db.insert(employees).values(values).returning({ id: employees.id });
}

export async function create(values: NewEmployee) {
  const [row] = await db.insert(employees).values(values).returning();
  return row;
}

export async function update(id: number, values: Partial<NewEmployee>) {
  const [row] = await db.update(employees).set(values).where(eq(employees.id, id)).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(employees)
    .where(eq(employees.id, id))
    .returning({ id: employees.id });
  return rows.length > 0;
}
