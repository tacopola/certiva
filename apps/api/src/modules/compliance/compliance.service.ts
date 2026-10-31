import { computeStatus, daysUntil, type CertStatus } from "../../lib/cert-expiry";
import { canAccess, KIND_DEPARTMENT, type Department } from "../../lib/departments";
import type { Role } from "../../lib/session";
import { WORK_PASS_LABELS } from "../notifications/notification.service";
import * as complianceRepository from "./compliance.repository";
import type { ComplianceKind, ListComplianceItemsQuery } from "./compliance.schema";

// Anything with an expiry date, in one shape
interface ComplianceItem {
  kind: ComplianceKind;
  id: number;
  department: Department;
  title: string;
  // Employee name, "Company" or the equipment id
  holder: string | null;
  projectName: string | null;
  // For employee certificates and work passes
  employeeType: "office_staff" | "worker" | null;
  expiryDate: string;
  daysLeft: number;
  status: CertStatus;
}

// Kinds this role can see
function visibleKinds(role: Role): ComplianceKind[] {
  return (Object.keys(KIND_DEPARTMENT) as ComplianceKind[]).filter((k) =>
    canAccess(role, KIND_DEPARTMENT[k])
  );
}

function item(
  kind: ComplianceKind,
  fields: Omit<ComplianceItem, "kind" | "department" | "daysLeft" | "status">
): ComplianceItem {
  return {
    kind,
    department: KIND_DEPARTMENT[kind],
    ...fields,
    daysLeft: daysUntil(fields.expiryDate),
    status: computeStatus(fields.expiryDate),
  };
}

async function loadItems(kinds: ComplianceKind[]): Promise<ComplianceItem[]> {
  const want = new Set(kinds);
  const [employeeCerts, companyCerts, equipmentRows, workPasses, passports] = await Promise.all([
    want.has("employee_certificate") ? complianceRepository.employeeCertificates() : [],
    want.has("company_certificate") ? complianceRepository.companyCertificatesWithType() : [],
    want.has("equipment_inspection") ? complianceRepository.equipmentInspections() : [],
    want.has("work_pass") ? complianceRepository.workPasses() : [],
    want.has("passport") ? complianceRepository.passports() : [],
  ]);

  return [
    ...employeeCerts.map((r) =>
      item("employee_certificate", {
        id: r.id,
        title: r.title,
        holder: r.holder,
        projectName: r.projectName,
        employeeType: r.employeeType,
        expiryDate: r.expiryDate,
      })
    ),
    ...companyCerts.map((r) =>
      item("company_certificate", {
        id: r.id,
        title: r.title,
        holder: "Company",
        projectName: null,
        employeeType: null,
        expiryDate: r.expiryDate,
      })
    ),
    ...equipmentRows.map((r) =>
      item("equipment_inspection", {
        id: r.id,
        title: `${r.name} inspection`,
        holder: r.identifier,
        projectName: r.projectName,
        employeeType: null,
        expiryDate: r.expiryDate,
      })
    ),
    ...workPasses.map((r) =>
      item("work_pass", {
        id: r.id,
        title: r.workPassType ? WORK_PASS_LABELS[r.workPassType] : "Work pass",
        holder: r.holder,
        projectName: r.projectName,
        employeeType: r.employeeType,
        expiryDate: r.expiryDate!,
      })
    ),
    ...passports.map((r) =>
      item("passport", {
        id: r.id,
        title: "Passport",
        holder: r.holder,
        projectName: r.projectName,
        employeeType: r.employeeType,
        expiryDate: r.expiryDate!,
      })
    ),
  ].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

export async function listItems(role: Role, query: ListComplianceItemsQuery) {
  const allowed = visibleKinds(role);
  const kinds = query.kinds ? query.kinds.filter((k) => allowed.includes(k)) : allowed;
  const items = await loadItems(kinds);
  return query.within === undefined ? items : items.filter((i) => i.daysLeft <= query.within!);
}

function tally(items: ComplianceItem[]) {
  return {
    valid: items.filter((i) => i.status === "valid").length,
    expiringSoon: items.filter((i) => i.status === "expiring_soon").length,
    expired: items.filter((i) => i.status === "expired").length,
  };
}

// Data for the Overview page
export async function summary(role: Role) {
  const kinds = visibleKinds(role);
  const [items, counts] = await Promise.all([loadItems(kinds), complianceRepository.headcounts()]);
  const departments = (["hr", "administrative"] as const)
    .filter((department) => canAccess(role, department))
    .map((department) => ({
      department,
      ...tally(items.filter((i) => i.department === department)),
    }));
  const byKind = kinds.map((kind) => ({ kind, ...tally(items.filter((i) => i.kind === kind)) }));
  return {
    counts: canAccess(role, "administrative") ? counts : { employees: counts.employees },
    departments,
    byKind,
    // Already sorted, most urgent first
    attention: items.filter((i) => i.status !== "valid").slice(0, 10),
  };
}
