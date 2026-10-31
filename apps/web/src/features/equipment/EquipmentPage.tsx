import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useProjects } from "@/features/projects/api";
import { useEquipment } from "./api";
import { EquipmentTable } from "./components/EquipmentTable";

export function EquipmentPage() {
  const equipment = useEquipment();
  const projects = useProjects();
  const error = equipment.error ?? projects.error;

  if (equipment.data && projects.data) {
    return <EquipmentTable equipment={equipment.data} projects={projects.data} />;
  }
  return error ? <LoadError error={error} /> : <EmployeeCertsSkeleton />;
}
