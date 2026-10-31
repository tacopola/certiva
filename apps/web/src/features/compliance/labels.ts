import type { ComplianceItem, ComplianceKind, Department } from "./api";

export const KIND_LABELS: Record<ComplianceKind, string> = {
  employee_certificate: "Employee certificate",
  company_certificate: "Company certificate",
  equipment_inspection: "Equipment / machine inspection",
  work_pass: "Work pass",
  passport: "Passport",
};

export const KIND_PLURALS: Record<ComplianceKind, string> = {
  employee_certificate: "Employee certificates",
  company_certificate: "Company certificates",
  equipment_inspection: "Equipment / machine inspections",
  work_pass: "Work passes",
  passport: "Passports",
};

export const DEPARTMENT_LABELS: Record<Department, string> = {
  hr: "Human Resource",
  administrative: "Administrative",
};

// Page where the item can be fixed
export function pageFor(item: Pick<ComplianceItem, "kind" | "employeeType">): string {
  switch (item.kind) {
    case "employee_certificate":
      return item.employeeType === "office_staff"
        ? "/hr/office-staff-certificates"
        : "/hr/worker-certificates";
    case "work_pass":
      return item.employeeType === "office_staff"
        ? "/hr/office-staff-work-passes"
        : "/hr/worker-work-passes";
    case "passport":
      return "/hr/passports";
    case "company_certificate":
      return "/administrative/company-certificates";
    case "equipment_inspection":
      return "/administrative/equipment";
  }
}

export const KIND_DEPARTMENT: Record<ComplianceKind, Department> = {
  employee_certificate: "hr",
  work_pass: "hr",
  passport: "hr",
  company_certificate: "administrative",
  equipment_inspection: "administrative",
};
