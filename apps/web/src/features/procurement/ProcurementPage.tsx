import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useProjects } from "@/features/projects/api";
import { useProcurementItems, type ProcurementCategory } from "./api";
import { ProcurementTable } from "./components/ProcurementTable";

// One trade tab in Procurement
export function ProcurementPage({ category }: { category: ProcurementCategory }) {
  const items = useProcurementItems(category);
  const projects = useProjects();
  const error = items.error ?? projects.error;

  if (items.data && projects.data) {
    return (
      <ProcurementTable
        key={category}
        category={category}
        items={items.data}
        projects={projects.data}
      />
    );
  }
  return error ? <LoadError error={error} /> : <EmployeeCertsSkeleton />;
}
