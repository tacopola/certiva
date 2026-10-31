import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useEmployees, type EmployeeType } from "./api";
import { WorkPassesTable } from "./components/WorkPassesTable";

// Work passes for office staff or workers
export function WorkPassesPage({
  employeeType,
  title,
}: {
  employeeType: EmployeeType;
  title: string;
}) {
  const employees = useEmployees(employeeType);
  if (employees.data) return <WorkPassesTable employees={employees.data} title={title} />;
  return employees.isError ? <LoadError error={employees.error} /> : <EmployeeCertsSkeleton />;
}
