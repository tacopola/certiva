import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useCertTypes } from "./api";
import { CertTypesTable } from "./components/CertTypesTable";

export function CertTypesPage() {
  const certTypes = useCertTypes();

  if (certTypes.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Certification types</CardTitle>
          <CardDescription>
            The reusable catalog records are created from · {certTypes.data.length} type
            {certTypes.data.length === 1 ? "" : "s"}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CertTypesTable certTypes={certTypes.data} />
        </CardContent>
      </Card>
    );
  }
  return certTypes.isError ? (
    <LoadError error={certTypes.error} />
  ) : (
    <TableSkeleton rows={5} cols={3} />
  );
}
