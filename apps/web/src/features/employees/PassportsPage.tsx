import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useEmployees } from "./api";
import { PassportsTable } from "./components/PassportsTable";

export function PassportsPage() {
  const employees = useEmployees();
  if (employees.data) return <PassportsTable employees={employees.data} />;
  return employees.isError ? <LoadError error={employees.error} /> : <EmployeeCertsSkeleton />;
}
