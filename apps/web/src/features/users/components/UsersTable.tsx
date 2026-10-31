import { useMemo, useState } from "react";
import { KeyRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { useAction } from "@/lib/useAction";
import { formatDateTime } from "@/lib/format";
import { useSessionUser, type Role } from "@/features/auth/api";
import {
  createUser,
  deleteUser,
  generatePassword,
  resetUserPassword,
  resetUserTwoFactor,
  ROLE_LABELS,
  setUserActive,
  updateUser,
  type UserAccount,
} from "../api";

const emptyForm = { name: "", email: "", role: "hr" as Role, password: "" };

function RoleSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string;
  value: Role;
  onChange: (r: Role) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as Role)} disabled={disabled}>
      <SelectTrigger id={id} className="w-[190px]" aria-label="Role">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(ROLE_LABELS).map(([role, label]) => (
          <SelectItem key={role} value={role}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// IT manages accounts here: create, edit, deactivate, reset, delete
export function UsersTable({ users }: { users: UserAccount[] }) {
  const me = useSessionUser();
  const action = useAction("users");
  const { isPending, error } = action;
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => roleFilter === "all" || u.role === roleFilter)
      .filter((u) => statusFilter === "all" || (statusFilter === "active") === u.active)
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [users, search, roleFilter, statusFilter]);

  const selection = useRowSelection(filtered.map((u) => u.id));
  const keyOf = (u: UserAccount) => u.id;

  function download() {
    return downloadReport("user accounts", [
      sheet("User accounts", selection.rowsToExport(users, filtered, keyOf), [
        { header: "Name", value: (u) => u.name, width: 24 },
        { header: "Email", value: (u) => u.email, width: 30 },
        { header: "Role", value: (u) => ROLE_LABELS[u.role], width: 24 },
        { header: "Status", value: (u) => (u.active ? "Active" : "Deactivated") },
        {
          header: "Two-factor",
          value: (u) => (u.role !== "it" ? "—" : u.totpEnabled ? "Set up" : "Not set up yet"),
          width: 16,
        },
        {
          header: "Last sign-in",
          value: (u) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"),
          width: 20,
        },
        { header: "Created", value: (u) => formatDateTime(u.createdAt), width: 20 },
      ]),
    ]);
  }

  function run(change: () => Promise<unknown>, onDone?: () => void) {
    setNotice(null);
    action.run(change, onDone);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const { email, password } = form;
    run(
      () => createUser(form),
      () => {
        setForm(emptyForm);
        setNotice(
          `Account created for ${email}. Temporary password: ${password} — share it securely.`
        );
      }
    );
  }

  function startEdit(u: UserAccount) {
    setResettingId(null);
    setEditingId(u.id);
    setEditForm({ name: u.name, email: u.email, role: u.role, password: "" });
  }

  function startReset(u: UserAccount) {
    setEditingId(null);
    setResettingId(u.id);
    setNewPassword(generatePassword());
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Provision an account</CardTitle>
          <CardDescription>
            Admin accounts use the Administrative department, HR accounts the Human Resource
            department. IT accounts can only use this portal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="user-name">Name</Label>
              <Input
                id="user-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="user-email">Email</Label>
              <Input
                id="user-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="user-role">Role</Label>
              <RoleSelect
                id="user-role"
                value={form.role}
                onChange={(role) => setForm({ ...form, role })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="user-password">Temporary password</Label>
              <div className="flex gap-2">
                <Input
                  id="user-password"
                  required
                  minLength={8}
                  className="w-[170px] font-mono"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForm({ ...form, password: generatePassword() })}
                >
                  Generate
                </Button>
              </div>
            </div>
            <Button type="submit" disabled={isPending}>
              Create account
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>User accounts</CardTitle>
            <CardDescription>
              {users.filter((u) => u.active).length} active of {users.length} accounts.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search name or email…"
              className="w-[200px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-[130px]" aria-label="Filter by role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="hr">HR</SelectItem>
                <SelectItem value="it">IT</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Deactivated</SelectItem>
              </SelectContent>
            </Select>
            <DownloadButton
              selectedCount={selection.selectedCount(users, keyOf)}
              totalCount={filtered.length}
              onDownload={download}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {notice && (
            <p className="mx-5 mb-4 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-sm text-success">
              {notice}
            </p>
          )}
          {error && <p className="px-5 pb-4 text-sm text-destructive">{error}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <SelectAllHead selection={selection} />
                <TableHead>Account</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last sign-in</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    No accounts match this filter.
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((u) => {
                const isMe = u.id === me.id;
                if (editingId === u.id) {
                  return (
                    <TableRow key={u.id}>
                      <TableCell />
                      <TableCell className="space-y-2">
                        <Input
                          aria-label="Name"
                          value={editForm.name}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        />
                        <Input
                          aria-label="Email"
                          type="email"
                          value={editForm.email}
                          onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                        />
                      </TableCell>
                      <TableCell>
                        <RoleSelect
                          value={editForm.role}
                          disabled={isMe}
                          onChange={(role) => setEditForm({ ...editForm, role })}
                        />
                      </TableCell>
                      <TableCell colSpan={2} />
                      <TableCell className="space-x-2 text-right">
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            run(
                              () =>
                                updateUser(u.id, {
                                  name: editForm.name,
                                  email: editForm.email,
                                  role: editForm.role,
                                }),
                              () => setEditingId(null)
                            )
                          }
                        >
                          Save
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                }
                return (
                  <TableRow key={u.id} className={u.active ? undefined : "opacity-60"}>
                    <SelectRowCell selection={selection} rowKey={u.id} label={u.email} />
                    <TableCell>
                      <p className="font-medium text-foreground">
                        {u.name}
                        {isMe && (
                          <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{ROLE_LABELS[u.role]}</TableCell>
                    <TableCell>
                      <Badge variant={u.active ? "success" : "secondary"}>
                        {u.active ? "Active" : "Deactivated"}
                      </Badge>
                      {u.role === "it" && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          2FA {u.totpEnabled ? "set up" : "not set up yet"}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                      {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}
                    </TableCell>
                    <TableCell className="text-right">
                      {resettingId === u.id ? (
                        <div className="flex items-center justify-end gap-2">
                          <KeyRound className="h-4 w-4 text-muted-foreground" />
                          <Input
                            aria-label="New password"
                            className="w-[160px] font-mono"
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                          />
                          <Button
                            size="sm"
                            disabled={isPending}
                            onClick={() =>
                              run(
                                () => resetUserPassword(u.id, newPassword),
                                () => {
                                  setResettingId(null);
                                  setNotice(
                                    `Password reset for ${u.email}. New password: ${newPassword} — share it securely.`
                                  );
                                }
                              )
                            }
                          >
                            Set password
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setResettingId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="space-x-2">
                          <Button size="sm" variant="soft" onClick={() => startEdit(u)}>
                            Edit
                          </Button>
                          <Button size="sm" variant="soft" onClick={() => startReset(u)}>
                            Reset password
                          </Button>
                          {u.role === "it" && u.totpEnabled && (
                            <Button
                              size="sm"
                              variant="soft"
                              disabled={isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Reset two-factor sign-in for ${u.email}? They will scan a new QR code at their next sign-in.`
                                  )
                                ) {
                                  run(
                                    () => resetUserTwoFactor(u.id),
                                    () => setNotice(`Two-factor sign-in reset for ${u.email}.`)
                                  );
                                }
                              }}
                            >
                              Reset 2FA
                            </Button>
                          )}
                          {!isMe && (
                            <Button
                              size="sm"
                              variant={u.active ? "soft-destructive" : "soft"}
                              disabled={isPending}
                              onClick={() => run(() => setUserActive(u.id, !u.active))}
                            >
                              {u.active ? "Deactivate" : "Reactivate"}
                            </Button>
                          )}
                          {!isMe && (
                            <Button
                              size="sm"
                              variant="soft-destructive"
                              disabled={isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Permanently delete ${u.email}? Consider deactivating instead.`
                                  )
                                ) {
                                  run(() => deleteUser(u.id));
                                }
                              }}
                            >
                              Delete
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
