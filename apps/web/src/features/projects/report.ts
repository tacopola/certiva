import { statusLabel } from "@/components/shared/StatusBadge";
import { api } from "@/lib/api";
import { canAccess } from "@/lib/departments";
import { downloadReport, sheet, yesNo, type ReportSheet } from "@/lib/report";
import type { Role } from "@/features/auth/api";
import type { EmployeeCertificate } from "@/features/employee-certificates/api";
import { workPassLabel, type Employee } from "@/features/employees/api";
import { CATEGORY_LABELS, type Equipment } from "@/features/equipment/api";
import { CATEGORIES, STATUS_LABELS, type ProcurementItem } from "@/features/procurement/api";
import { PROJECT_STATUS_LABELS, type Project } from "./api";

const TYPE_LABELS = { office_staff: "Office staff", worker: "Worker" } as const;

// Excel report for the chosen projects: workers, their certificates,
// equipment and procurement, one sheet each
export async function downloadProjectReport(projects: Project[], role: Role) {
  const ids = new Set(projects.map((p) => p.id));
  const codeOf = new Map(projects.map((p) => [p.id, p.code]));
  const withProcurement = canAccess(role, "procurement");

  const [employees, certificates, equipment, procurement] = await Promise.all([
    api<Employee[]>("/employees"),
    api<EmployeeCertificate[]>("/employee-certificates"),
    api<Equipment[]>("/equipment"),
    withProcurement ? api<ProcurementItem[]>("/procurement") : Promise.resolve([]),
  ]);

  const onSite = <T extends { projectId: number | null }>(rows: T[]) =>
    rows.filter((r) => r.projectId !== null && ids.has(r.projectId));
  // Show which of the chosen projects each employee is on
  const sitesOf = (e: Employee) =>
    e.projects
      .filter((p) => ids.has(p.id))
      .map((p) => p.code)
      .join(", ");
  const workers = employees.filter((e) => sitesOf(e));
  const workerById = new Map(workers.map((e) => [e.id, e]));
  const workerCerts = certificates.filter((c) => workerById.has(c.employeeId));
  const machines = onSite(equipment);
  const purchases = onSite(procurement);
  const project = (row: { projectId: number | null }) => codeOf.get(row.projectId!) ?? "";

  const sheets: ReportSheet[] = [
    sheet("Projects", projects, [
      { header: "Code", value: (p) => p.code },
      { header: "Name", value: (p) => p.name, width: 28 },
      { header: "Status", value: (p) => PROJECT_STATUS_LABELS[p.status] },
      { header: "Location", value: (p) => p.location, width: 20 },
      { header: "Client", value: (p) => p.client, width: 20 },
      { header: "Start", value: (p) => p.startDate },
      { header: "End", value: (p) => p.endDate },
      { header: "Workers", value: (p) => p.headcount },
      { header: "Non-compliant workers", value: (p) => p.nonCompliantCount },
      { header: "Equipment / Machine", value: (p) => p.equipmentCount },
      { header: "Overdue inspections", value: (p) => p.equipmentOverdueCount },
      ...(withProcurement
        ? [
            {
              header: "Open procurement",
              value: (p: Project) =>
                purchases.filter(
                  (i) =>
                    i.projectId === p.id && i.status !== "delivered" && i.status !== "cancelled"
                ).length,
            },
            {
              header: "Procurement value (S$)",
              value: (p: Project) =>
                purchases
                  .filter((i) => i.projectId === p.id && i.status !== "cancelled")
                  .reduce((sum, i) => sum + (i.total ?? 0), 0),
              width: 22,
            },
          ]
        : []),
    ]),
    sheet("Workers", workers, [
      { header: "Project", value: sitesOf },
      { header: "Employee", value: (e) => e.name, width: 24 },
      { header: "Type", value: (e) => TYPE_LABELS[e.employeeType] },
      { header: "Department", value: (e) => e.department },
      {
        header: "Work pass",
        value: (e) => workPassLabel(e.workPassType),
      },
      { header: "NRIC/FIN", value: (e) => e.nricFin },
      { header: "Work permit no.", value: (e) => e.workPassNumber },
      { header: "Work permit expiry", value: (e) => e.workPassExpiry },
      {
        header: "Pass status",
        value: (e) => (e.workPassStatus ? statusLabel(e.workPassStatus) : ""),
      },
      { header: "Passport expiry", value: (e) => e.passportExpiry, width: 16 },
      {
        header: "Certificates",
        value: (e) => workerCerts.filter((c) => c.employeeId === e.id).length,
      },
      {
        header: "Expired certificates",
        value: (e) =>
          workerCerts.filter((c) => c.employeeId === e.id && c.status === "expired").length,
      },
    ]),
    sheet("Worker certificates", workerCerts, [
      { header: "Project", value: (c) => sitesOf(workerById.get(c.employeeId)!) },
      { header: "Employee", value: (c) => workerById.get(c.employeeId)!.name, width: 24 },
      { header: "Certification", value: (c) => c.certification?.name, width: 24 },
      { header: "Issued", value: (c) => c.issueDate },
      { header: "Expires", value: (c) => c.expiryDate },
      { header: "Status", value: (c) => statusLabel(c.status) },
      { header: "File attached", value: (c) => yesNo(c.fileUrl) },
    ]),
    sheet("Equipment - Machine", machines, [
      { header: "Project", value: project },
      { header: "Name", value: (m) => m.name, width: 24 },
      { header: "Serial / reg. no.", value: (m) => m.identifier },
      { header: "Category", value: (m) => CATEGORY_LABELS[m.category], width: 28 },
      { header: "Last inspected", value: (m) => m.lastInspectionDate },
      { header: "Next inspection due", value: (m) => m.nextInspectionDate },
      { header: "Status", value: (m) => statusLabel(m.status) },
    ]),
  ];

  if (withProcurement) {
    sheets.push(
      sheet("Procurement", purchases, [
        { header: "Project", value: project },
        { header: "Trade", value: (i) => CATEGORIES[i.category].label },
        { header: "Item", value: (i) => i.description, width: 28 },
        { header: "Supplier", value: (i) => i.supplier, width: 20 },
        { header: "Qty", value: (i) => i.quantity },
        { header: "Unit", value: (i) => i.unit },
        { header: "Unit price (S$)", value: (i) => i.unitPrice },
        { header: "Total (S$)", value: (i) => i.total },
        { header: "PO no.", value: (i) => i.poNumber },
        { header: "Required by", value: (i) => i.requiredBy },
        { header: "Status", value: (i) => STATUS_LABELS[i.status] },
        { header: "Delivered on", value: (i) => i.deliveredOn },
        { header: "Late", value: (i) => yesNo(i.late) },
      ])
    );
  }

  await downloadReport(
    projects.length === 1 ? `project ${projects[0].code} report` : "projects report",
    sheets
  );
}
