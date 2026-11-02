import { Link } from "react-router";
import { ShieldAlert, UserCheck, UserX, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuditLog } from "@/features/audit/api";
import { AuditTable } from "@/features/audit/components/AuditTable";
import { TeamsCard } from "@/features/teams/TeamsCard";
import { ROLE_LABELS, useUsers } from "@/features/users/api";
import { MfaPolicyCard } from "./MfaPolicyCard";
import { ReminderRoutingCard } from "./ReminderRoutingCard";
import { formatDateTime } from "@/lib/format";

// The tenant admin's area: accounts, teams, settings and recent activity
export function SettingsPage() {
  const users = useUsers();
  const recent = useAuditLog({ limit: 8, offset: 0 });
  const failed = useAuditLog({ action: "auth.login_failed", limit: 1, offset: 0 });

  const list = users.data ?? [];
  const active = list.filter((u) => u.status === "active");
  const deactivated = list.filter((u) => u.status === "suspended");
  const recentSignIns = [...list]
    .filter((u) => u.lastLoginAt)
    .sort((a, b) => b.lastLoginAt!.localeCompare(a.lastLoginAt!))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        title="Users & settings"
        description="Accounts, teams, sign-in policy and recent activity."
      />
      <main className="flex-1 space-y-6 px-8 py-6">
        {users.isError && <LoadError error={users.error} />}
        {!users.data && !users.isError && <TableSkeleton rows={6} cols={4} />}
        {users.data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Accounts"
                value={list.length}
                icon={Users}
                hint={(Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[])
                  .map((r) => `${list.filter((u) => u.role === r).length} ${ROLE_LABELS[r]}`)
                  .join(" · ")}
              />
              <StatCard label="Active" value={active.length} icon={UserCheck} tone="success" />
              <StatCard
                label="Deactivated"
                value={deactivated.length}
                icon={UserX}
                tone={deactivated.length > 0 ? "warning" : "default"}
              />
              <StatCard
                label="Failed sign-ins"
                value={failed.data?.total ?? "—"}
                icon={ShieldAlert}
                tone={(failed.data?.total ?? 0) > 0 ? "destructive" : "default"}
                hint="All time"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <MfaPolicyCard />
              <ReminderRoutingCard />
            </div>
            <TeamsCard />

            <div className="grid gap-6 xl:grid-cols-3">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between space-y-0">
                  <div>
                    <CardTitle>Recent sign-ins</CardTitle>
                    <CardDescription>Last time each account signed in.</CardDescription>
                  </div>
                  <Link
                    to="/settings/users"
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    Manage →
                  </Link>
                </CardHeader>
                <CardContent>
                  {recentSignIns.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nobody has signed in yet.</p>
                  ) : (
                    <ul className="divide-y divide-border text-sm">
                      {recentSignIns.map((u) => (
                        <li key={u.id} className="flex items-center justify-between gap-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">{u.name}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {ROLE_LABELS[u.role]}
                            </p>
                          </div>
                          <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                            {formatDateTime(u.lastLoginAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card className="xl:col-span-2">
                <CardHeader className="flex flex-row items-start justify-between space-y-0">
                  <div>
                    <CardTitle>Recent activity</CardTitle>
                    <CardDescription>Latest audit log entries.</CardDescription>
                  </div>
                  <Link
                    to="/settings/audit-log"
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    Full log →
                  </Link>
                </CardHeader>
                <CardContent className="p-0">
                  {recent.data ? <AuditTable entries={recent.data.entries} compact /> : null}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>
    </>
  );
}
