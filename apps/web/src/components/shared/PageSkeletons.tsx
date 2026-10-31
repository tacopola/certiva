import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function TableSkeleton({ rows = 6, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex gap-4 border-b border-border pb-3">
            {Array.from({ length: cols }).map((_, i) => (
              <Skeleton key={i} className="h-3 flex-1" />
            ))}
          </div>
          {Array.from({ length: rows }).map((_, r) => (
            <div key={r} className="flex gap-4 py-1">
              {Array.from({ length: cols }).map((_, c) => (
                <Skeleton key={c} className="h-4 flex-1" />
              ))}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function EmployeeCertsSkeleton() {
  return (
    <>
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-3 w-full rounded-full" />
        </CardContent>
      </Card>
      <div className="mt-6">
        <TableSkeleton rows={5} cols={5} />
      </div>
    </>
  );
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <Card>
      <CardContent className="py-8 text-center text-sm text-destructive">
        {error instanceof Error ? error.message : "Failed to load"}
      </CardContent>
    </Card>
  );
}
