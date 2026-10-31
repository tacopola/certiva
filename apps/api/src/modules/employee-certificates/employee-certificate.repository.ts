import { and, eq, inArray, db } from "@certiva/db";
import { employeeCertifications, employees } from "@certiva/db/schema";
import type { EmployeeType } from "../employees/employee.schema";

type NewEmployeeCertificate = typeof employeeCertifications.$inferInsert;

// Records with their type, optionally for one employee type
export function listWithCertification(
  filter: { employeeType?: EmployeeType; employeeId?: number } = {}
) {
  const { employeeType, employeeId } = filter;
  return db.query.employeeCertifications.findMany({
    where: and(
      employeeType
        ? inArray(
            employeeCertifications.employeeId,
            db
              .select({ id: employees.id })
              .from(employees)
              .where(eq(employees.employeeType, employeeType))
          )
        : undefined,
      employeeId ? eq(employeeCertifications.employeeId, employeeId) : undefined
    ),
    with: { certification: true },
    orderBy: employeeCertifications.id,
  });
}

export async function findById(id: number) {
  const [row] = await db
    .select()
    .from(employeeCertifications)
    .where(eq(employeeCertifications.id, id));
  return row;
}

// One insert, so it's all or nothing
export function createMany(values: NewEmployeeCertificate[]) {
  return db
    .insert(employeeCertifications)
    .values(values)
    .returning({ id: employeeCertifications.id });
}

export async function create(values: NewEmployeeCertificate) {
  const [row] = await db.insert(employeeCertifications).values(values).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(employeeCertifications)
    .where(eq(employeeCertifications.id, id))
    .returning({ id: employeeCertifications.id });
  return rows.length > 0;
}
