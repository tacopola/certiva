import { Link } from "react-router";
import { AlertTriangle, Building2, ShoppingCart, Truck, Users } from "lucide-react";
import { ComplianceBar } from "@/components/shared/ComplianceBar";
import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { can, useSessionUser } from "@/features/auth/api";
import { formatMoney, useProcurementSummary } from "@/features/procurement/api";
import { downloadReport, sheet } from "@/lib/report";
import { useComplianceSummary, type ComplianceSummary } from "./api";
import { ComplianceItemsTable } from "./components/ComplianceItemsTable";
import { DEPARTMENT_LABELS, KIND_DEPARTMENT, KIND_PLURALS } from "./labels";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const DEPARTMENT_LINKS = { hr: "/hr", administrative: "/administrative" } as const;
const DEPARTMENT_ICONS = { hr: Users, administrative: Building2 } as const;

// The dashboard as Excel: totals only, so viewers can export it too
function downloadSummary(data: ComplianceSummary) {
  return downloadReport("compliance summary", [
    sheet("By type", data.byKind, [
      { header: "Type", value: (k) => KIND_PLURALS[k.kind], width: 32 },
      { header: "Group", value: (k) => DEPARTMENT_LABELS[KIND_DEPARTMENT[k.kind]], width: 18 },
      { header: "Valid", value: (k) => k.valid },
      { header: "Expiring soon", value: (k) => k.expiringSoon, width: 14 },
      { header: "Expired", value: (k) => k.expired },
      { header: "Total", value: (k) => k.valid + k.expiringSoon + k.expired },
    ]),
  ]);
}

export function OverviewPage() {
  const user = useSessionUser();
  const summary = useComplianceSummary();
  // Viewers get the totals; the named items and links need access to the records
  const canOpen = can(user, "records.read");
  const procurement = useProcurementSummary(true);
  const data = summary.data;

  const needsAttention = data
    ? data.departments.reduce((n, d) => n + d.expired + d.expiringSoon, 0)
    : 0;
  const expired = data ? data.departments.reduce((n, d) => n + d.expired, 0) : 0;

  return (
    <>
      <PageHeader
        title="Overview"
        description={`Welcome back, ${user.name.split(" ")[0]}. Compliance and procurement at a glance.`}
        actions={
          data && can(user, "reports.export") ? (
            <DownloadButton selectedCount={0} totalCount={data.byKind.length} onDownload={() => downloadSummary(data)} />
          ) : undefined
        }
      />
      <main className="flex-1 space-y-6 px-8 py-6">
        {summary.isError && <LoadError error={summary.error} />}
        {!data && !summary.isError && <TableSkeleton rows={6} cols={4} />}
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard label="Employees" value={data.counts.employees} icon={Users} />
              {data.counts.activeProjects !== undefined && (
                <StatCard
                  label="Active projects"
                  value={data.counts.activeProjects}
                  icon={Building2}
                />
              )}
              {data.counts.equipment !== undefined && (
                <StatCard label="Equipment / Machine" value={data.counts.equipment} icon={Truck} />
              )}
              {procurement.data && (
                <StatCard
                  label="Open procurement"
                  value={procurement.data.open}
                  icon={ShoppingCart}
                  tone={procurement.data.late > 0 ? "warning" : "default"}
                  hint={`${procurement.data.late} late · ${formatMoney(procurement.data.openValue)}`}
                />
              )}
              <StatCard
                label="Needs attention"
                value={needsAttention}
                icon={AlertTriangle}
                tone={expired > 0 ? "destructive" : needsAttention > 0 ? "warning" : "success"}
                hint={expired > 0 ? `${expired} already expired` : "Nothing expired"}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {data.departments.map((d) => {
                const Icon = DEPARTMENT_ICONS[d.department];
                return (
                  <Card key={d.department}>
                    <CardHeader className="flex flex-row items-start justify-between space-y-0">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-primary" />
                          {DEPARTMENT_LABELS[d.department]}
                        </CardTitle>
                        <CardDescription>
                          {plural(d.valid + d.expiringSoon + d.expired, "tracked record")}
                        </CardDescription>
                      </div>
                      {canOpen && (
                        <Link
                          to={DEPARTMENT_LINKS[d.department]}
                          className="text-sm font-semibold text-primary hover:underline"
                        >
                          Open →
                        </Link>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ComplianceBar
                        valid={d.valid}
                        expiringSoon={d.expiringSoon}
                        expired={d.expired}
                      />
                      <ul className="divide-y divide-border text-sm">
                        {data.byKind
                          .filter((k) => KIND_DEPARTMENT[k.kind] === d.department)
                          .map((k) => (
                            <li key={k.kind} className="flex justify-between py-2">
                              <span className="text-foreground">{KIND_PLURALS[k.kind]}</span>
                              <span className="tabular-nums text-muted-foreground">
                                {k.expired > 0 && (
                                  <span className="font-semibold text-destructive">
                                    {k.expired} expired ·{" "}
                                  </span>
                                )}
                                {k.expiringSoon} expiring · {k.valid + k.expiringSoon + k.expired}{" "}
                                total
                              </span>
                            </li>
                          ))}
                      </ul>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {canOpen && (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between space-y-0">
                  <div>
                    <CardTitle>Needs attention</CardTitle>
                    <CardDescription>The most urgent expired or expiring items.</CardDescription>
                  </div>
                  <div className="flex gap-4">
                    {data.departments.map((d) => (
                      <Link
                        key={d.department}
                        to={`${DEPARTMENT_LINKS[d.department]}/renewals`}
                        className="text-sm font-semibold text-primary hover:underline"
                      >
                        {DEPARTMENT_LABELS[d.department]} renewals →
                      </Link>
                    ))}
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <ComplianceItemsTable
                    items={data.attention}
                    showDepartment={data.departments.length > 1}
                    emptyMessage="Everything is valid. Nothing expires in the next 30 days."
                  />
                </CardContent>
              </Card>
            )}
          </>
        )}
      </main>
    </>
  );
}
