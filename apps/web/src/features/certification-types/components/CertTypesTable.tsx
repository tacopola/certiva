import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { can, useSessionUser } from "@/features/auth/api";
import { createCertType, updateCertType, deleteCertType, type CertType } from "../api";

type CertTypeForm = { name: string; issuingBody: string; validityMonths: string };

function toInput(f: CertTypeForm) {
  return { ...f, validityMonths: Number(f.validityMonths) };
}

export function CertTypesTable({ certTypes }: { certTypes: CertType[] }) {
  // Tenant admins manage the catalog; users see it (the API enforces this)
  const canManage = can(useSessionUser(), "compliance_types.manage");
  const { run, isPending, error } = useAction("certTypes");
  const [form, setForm] = useState<CertTypeForm>({ name: "", issuingBody: "", validityMonths: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<CertTypeForm>({
    name: "",
    issuingBody: "",
    validityMonths: "",
  });

  const selection = useRowSelection(certTypes.map((ct) => ct.id));
  const keyOf = (ct: CertType) => ct.id;

  function download() {
    return downloadReport("certification types", [
      sheet("Certification types", selection.rowsToExport(certTypes, certTypes, keyOf), [
        { header: "Name", value: (ct) => ct.name, width: 28 },
        { header: "Issuing body", value: (ct) => ct.issuingBody, width: 22 },
        { header: "Validity (months)", value: (ct) => ct.validityMonths, width: 18 },
      ]),
    ]);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => createCertType(toInput(form)),
      () => setForm({ name: "", issuingBody: "", validityMonths: "" })
    );
  }

  function startEdit(ct: CertType) {
    setEditingId(ct.id);
    setEditForm({
      name: ct.name,
      issuingBody: ct.issuingBody ?? "",
      validityMonths: String(ct.validityMonths),
    });
  }

  function handleSaveEdit(id: number) {
    run(
      () => updateCertType(id, toInput(editForm)),
      () => setEditingId(null)
    );
  }

  function handleDelete(id: number) {
    if (!window.confirm("Delete this certification type?")) return;
    run(() => deleteCertType(id));
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <form
          onSubmit={handleAdd}
          className="flex flex-wrap items-end gap-3 border-b border-border pb-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ct-name">Name</Label>
            <Input
              id="ct-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ct-issuer">Issuing body</Label>
            <Input
              id="ct-issuer"
              value={form.issuingBody}
              onChange={(e) => setForm({ ...form, issuingBody: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ct-validity">Validity (months)</Label>
            <Input
              id="ct-validity"
              type="number"
              min={1}
              required
              value={form.validityMonths}
              onChange={(e) => setForm({ ...form, validityMonths: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={isPending}>
            Add type
          </Button>
        </form>
      )}
      <div className="flex items-center justify-between gap-3">
        <div>{error && <p className="text-sm text-destructive">{error}</p>}</div>
        <DownloadButton
          selectedCount={selection.selectedCount(certTypes, keyOf)}
          totalCount={certTypes.length}
          onDownload={download}
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <SelectAllHead selection={selection} />
            <TableHead>Name</TableHead>
            <TableHead>Issuing body</TableHead>
            <TableHead>Validity</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {certTypes.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                No certification types yet.
              </TableCell>
            </TableRow>
          )}
          {certTypes.map((ct) =>
            editingId === ct.id ? (
              <TableRow key={ct.id}>
                <TableCell />
                <TableCell>
                  <Input
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    value={editForm.issuingBody}
                    onChange={(e) => setEditForm({ ...editForm, issuingBody: e.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={1}
                    value={editForm.validityMonths}
                    onChange={(e) => setEditForm({ ...editForm, validityMonths: e.target.value })}
                  />
                </TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button size="sm" disabled={isPending} onClick={() => handleSaveEdit(ct.id)}>
                    Save
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              <TableRow key={ct.id}>
                <SelectRowCell selection={selection} rowKey={ct.id} label={ct.name} />
                <TableCell className="font-medium text-foreground">{ct.name}</TableCell>
                <TableCell className="text-muted-foreground">{ct.issuingBody ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{ct.validityMonths} months</TableCell>
                <TableCell className="space-x-2 text-right">
                  {canManage && (
                    <>
                      <Button size="sm" variant="soft" onClick={() => startEdit(ct)}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="soft-destructive"
                        disabled={isPending}
                        onClick={() => handleDelete(ct.id)}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            )
          )}
        </TableBody>
      </Table>
    </div>
  );
}
