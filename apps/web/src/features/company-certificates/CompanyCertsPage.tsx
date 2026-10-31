import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useCertTypes } from "@/features/certification-types/api";
import { useCompanyCertificates } from "./api";
import { CompanyCertsTable } from "./components/CompanyCertsTable";

export function CompanyCertsPage() {
  const records = useCompanyCertificates();
  const certTypes = useCertTypes();
  const error = records.error ?? certTypes.error;

  if (records.data && certTypes.data) {
    return <CompanyCertsTable canEdit records={records.data} certTypes={certTypes.data} />;
  }
  return error ? <LoadError error={error} /> : <TableSkeleton rows={6} cols={5} />;
}
