import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useCertTypes } from "@/features/certification-types/api";
import { useEmployees, type EmployeeType } from "@/features/employees/api";
import { useEmployeeCertificates } from "./api";
import { EmployeeCertsTable } from "./components/EmployeeCertsTable";

// Used by both the office staff and worker certificate tabs
export function EmployeeCertsPage({
  employeeType,
  title,
}: {
  employeeType: EmployeeType;
  title: string;
}) {
  const employees = useEmployees(employeeType);
  const records = useEmployeeCertificates(employeeType);
  const certTypes = useCertTypes();
  const error = employees.error ?? records.error ?? certTypes.error;

  if (employees.data && records.data && certTypes.data) {
    return (
      <EmployeeCertsTable
        title={title}
        canEdit
        employees={employees.data}
        records={records.data}
        certTypes={certTypes.data}
      />
    );
  }
  return error ? <LoadError error={error} /> : <EmployeeCertsSkeleton />;
}
