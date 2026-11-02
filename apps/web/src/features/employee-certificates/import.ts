import { api } from "@certiva/ui/api";
import type { ImportColumn } from "@/lib/spreadsheetImport";

export const CERTIFICATE_IMPORT_COLUMNS: ImportColumn[] = [
  {
    header: "Employee",
    key: "employee",
    required: true,
    example: "Tan Wei Ming",
    hint: "Exactly as in Human Resource → Employees",
  },
  {
    header: "Certification",
    key: "certification",
    required: true,
    example: "CSOC",
    hint: "Exactly as in Administrative → Certification types",
  },
  {
    header: "Issue date",
    key: "issueDate",
    required: true,
    example: "2026-01-10",
    hint: "Date (YYYY-MM-DD or DD/MM/YYYY). Expiry is calculated from the certification type.",
  },
  {
    header: "Custom validity (months)",
    key: "customValidityMonths",
    example: "",
    hint: "Optional — only if this record's validity differs from the type's default",
  },
];

export function importCertificates(rows: Record<string, unknown>[]) {
  return api<{ imported: number }>("/employee-certificates/import", {
    method: "POST",
    body: { rows },
  });
}
