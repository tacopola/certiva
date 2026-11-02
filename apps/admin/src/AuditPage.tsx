import { errorMessage } from "@certiva/ui/api";
import { Card, CardContent, CardHeader, CardTitle } from "@certiva/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@certiva/ui/table";
import { useAudit } from "./api";

// Every service admin sign-in and action (newest first)
export function AuditPage() {
  const audit = useAudit();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Audit log</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {audit.isError && <p className="px-5 pb-4 text-sm text-destructive">{errorMessage(audit.error)}</p>}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {audit.data?.entries.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                  {new Date(e.createdAt).toLocaleString()}
                </TableCell>
                <TableCell className="text-muted-foreground">{e.actorEmail ?? "—"}</TableCell>
                <TableCell>
                  <p>{e.summary}</p>
                  <p className="font-mono text-xs text-muted-foreground">{e.action}</p>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
