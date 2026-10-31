import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useEmployees } from "./api";
import { EmployeesTable } from "./components/EmployeesTable";

export function EmployeesPage() {
  const employees = useEmployees();
  if (employees.data) return <EmployeesTable employees={employees.data} />;
  return employees.isError ? (
    <LoadError error={employees.error} />
  ) : (
    <TableSkeleton rows={8} cols={3} />
  );
}
