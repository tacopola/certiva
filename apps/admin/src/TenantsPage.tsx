import { useState } from "react";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@certiva/ui/api";
import { Badge } from "@certiva/ui/badge";
import { Button } from "@certiva/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@certiva/ui/card";
import { Input } from "@certiva/ui/input";
import { Label } from "@certiva/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@certiva/ui/table";
import { useTenants, type Tenant } from "./api";

const FIELDS = [
  { name: "name", label: "Company name" },
  { name: "subdomain", label: "Subdomain", hint: "e.g. acme → acme.certiva…" },
  { name: "adminName", label: "First tenant admin" },
  { name: "adminEmail", label: "Their email", type: "email" },
] as const;

// Create a tenant: its settings, roles and an invited first admin, in one go
function CreateTenantCard() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const body = Object.fromEntries(new FormData(formEl));
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const { tenant, inviteSent } = await api<{ tenant: Tenant; inviteSent: boolean }>("/tenants", {
        method: "POST",
        body: { ...body, mfaPolicy: body.mfaPolicy ? "required" : "optional" },
      });
      formEl.reset();
      setNotice(
        `Created ${tenant.name}. ${inviteSent ? `Invite sent to ${body.adminEmail}.` : `The invite email failed: resend it from the tenant page.`}`
      );
      await queryClient.invalidateQueries({ queryKey: ["tenants"] });
    } catch (err) {
      setError(errorMessage(err));
    }
    setPending(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>New tenant</CardTitle>
        <CardDescription>The first tenant admin gets an email to set a password and two-factor sign-in.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          {FIELDS.map((f) => (
            <div key={f.name} className="flex flex-col gap-1.5">
              <Label htmlFor={f.name}>{f.label}</Label>
              <Input id={f.name} name={f.name} type={"type" in f ? f.type : "text"} required placeholder={"hint" in f ? f.hint : undefined} />
            </div>
          ))}
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="mfaPolicy" /> Require 2FA for everyone
          </label>
          <Button type="submit" disabled={pending}>
            Create tenant
          </Button>
        </form>
        {notice && <p className="mt-3 text-sm text-success">{notice}</p>}
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

export function TenantsPage() {
  const tenants = useTenants();
  return (
    <div className="space-y-6">
      <CreateTenantCard />
      <Card>
        <CardHeader>
          <CardTitle>Tenants</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {tenants.isError && <p className="px-5 pb-4 text-sm text-destructive">{errorMessage(tenants.error)}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Subdomain</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tenants.data?.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Link to={`/tenants/${t.id}`} className="font-semibold text-primary hover:underline">
                      {t.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-sm">{t.subdomain}</TableCell>
                  <TableCell>
                    <Badge variant={t.status === "active" ? "success" : "secondary"}>{t.status}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{new Date(t.createdAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
