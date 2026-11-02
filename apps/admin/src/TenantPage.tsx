import { useState } from "react";
import { Link, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ROLE_KEYS, SYSTEM_ROLES, type RoleKey } from "@certiva/shared";
import { api, errorMessage } from "@certiva/ui/api";
import { Badge } from "@certiva/ui/badge";
import { Button } from "@certiva/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@certiva/ui/card";
import { Input } from "@certiva/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@certiva/ui/table";
import { useTenant, useTenantUsers } from "./api";

function RoleSelect({ value, onChange }: { value: RoleKey; onChange: (r: RoleKey) => void }) {
  return (
    <select
      aria-label="Role"
      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
      value={value}
      onChange={(e) => onChange(e.target.value as RoleKey)}
    >
      {ROLE_KEYS.map((k) => (
        <option key={k} value={k}>
          {SYSTEM_ROLES[k].name}
        </option>
      ))}
    </select>
  );
}

// One tenant: suspend or reactivate it, and manage its users
export function TenantPage() {
  const id = Number(useParams().id);
  const queryClient = useQueryClient();
  const tenant = useTenant(id);
  const users = useTenantUsers(id);
  const [role, setRole] = useState<RoleKey>("user");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function run(change: () => Promise<unknown>, done?: string) {
    setPending(true);
    setMessage(null);
    try {
      await change();
      if (done) setMessage({ ok: true, text: done });
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err) });
    }
    await queryClient.invalidateQueries({ queryKey: ["tenants"] });
    setPending(false);
  }

  const post = (path: string, body?: unknown) => api(`/tenants/${id}${path}`, { method: "POST", body });

  if (!tenant.data) return <p className="text-sm text-muted-foreground">{tenant.isError ? errorMessage(tenant.error) : "Loading…"}</p>;
  const t = tenant.data;
  const suspended = t.status === "suspended";

  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
        ← Tenants
      </Link>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              {t.name} <Badge variant={suspended ? "secondary" : "success"}>{t.status}</Badge>
            </CardTitle>
            <CardDescription className="font-mono">{t.subdomain}</CardDescription>
          </div>
          <Button
            variant={suspended ? "default" : "destructive"}
            disabled={pending}
            onClick={() => {
              if (suspended || window.confirm(`Suspend ${t.name}? Everyone is signed out and can't sign in; reminders stop. Data is kept.`)) {
                run(() => post(suspended ? "/reactivate" : "/suspend"));
              }
            }}
          >
            {suspended ? "Reactivate" : "Suspend"}
          </Button>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Users</CardTitle>
          <CardDescription>Changes here are also in the tenant's own audit log, under your email.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const formEl = e.currentTarget;
              const { name, email } = Object.fromEntries(new FormData(formEl));
              run(async () => {
                await post("/users", { name, email, role });
                formEl.reset();
              }, `Invite sent to ${email}.`);
            }}
          >
            <Input name="name" placeholder="Name" aria-label="Name" required className="w-[180px]" />
            <Input name="email" type="email" placeholder="Email" aria-label="Email" required className="w-[220px]" />
            <RoleSelect value={role} onChange={setRole} />
            <Button type="submit" disabled={pending}>
              Invite user
            </Button>
          </form>
          {message && <p className={`text-sm ${message.ok ? "text-success" : "text-destructive"}`}>{message.text}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.data?.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    <RoleSelect value={u.role} onChange={(r) => run(() => api(`/tenants/${id}/users/${u.id}`, { method: "PATCH", body: { role: r } }))} />
                  </TableCell>
                  <TableCell>
                    {u.status} · 2FA {u.totpEnabled ? "on" : "off"}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    {u.status === "invited" && (
                      <Button size="sm" variant="soft" disabled={pending} onClick={() => run(() => post(`/users/${u.id}/resend-invite`), `Invite re-sent to ${u.email}.`)}>
                        Resend invite
                      </Button>
                    )}
                    {u.totpEnabled && (
                      <Button size="sm" variant="soft" disabled={pending} onClick={() => run(() => post(`/users/${u.id}/reset-2fa`), `2FA reset for ${u.email}.`)}>
                        Reset 2FA
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={u.status === "suspended" ? "soft" : "soft-destructive"}
                      disabled={pending}
                      onClick={() => run(() => post(`/users/${u.id}/${u.status === "suspended" ? "activate" : "deactivate"}`))}
                    >
                      {u.status === "suspended" ? "Reactivate" : "Deactivate"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
