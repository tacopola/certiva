import { api } from "@certiva/ui/api";
import { choice, type ImportColumn } from "@/lib/spreadsheetImport";
import { WORK_PASS_LABELS } from "./api";

export const EMPLOYEE_IMPORT_COLUMNS: ImportColumn[] = [
  {
    header: "Name",
    key: "name",
    required: true,
    example: "Tan Wei Ming",
    hint: "Full name. Must be unique — certificates are matched to employees by name.",
  },
  {
    header: "Type",
    key: "employeeType",
    required: true,
    example: "Worker",
    hint: "Worker or Office staff",
    parse: choice({ worker: "Worker", office_staff: "Office staff" }),
  },
  { header: "Department", key: "department", example: "Site", hint: "Optional" },
  { header: "Email", key: "email", example: "", hint: "Optional" },
  {
    header: "Pass type",
    key: "workPassType",
    example: "Work Permit",
    hint: "Work Permit, S Pass, E Pass, or Local (Singapore citizen / PR). Blank = not recorded.",
    // Older sheets spell out "Employment Pass".
    parse: (text) =>
      choice(WORK_PASS_LABELS)(/^employment pass$/i.test(text.trim()) ? "E Pass" : text),
  },
  {
    header: "Pass no.",
    key: "workPassNumber",
    example: "WP0012345",
    hint: "Optional. Leave blank for Local.",
  },
  {
    header: "Pass expiry",
    key: "workPassExpiry",
    example: "2027-06-30",
    hint: "Date (YYYY-MM-DD or DD/MM/YYYY). Leave blank for Local.",
  },
  {
    header: "Passport expiry",
    key: "passportExpiry",
    example: "2030-01-15",
    hint: "Optional date",
  },
];

export function importEmployees(rows: Record<string, unknown>[]) {
  return api<{ imported: number }>("/employees/import", { method: "POST", body: { rows } });
}
