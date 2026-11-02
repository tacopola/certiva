import { api } from "@certiva/ui/api";
import { choice, type ImportColumn } from "@/lib/spreadsheetImport";
import { CATEGORY_LABELS } from "./api";

const SHORT_CATEGORY_LABELS = Object.fromEntries(
  Object.entries(CATEGORY_LABELS).map(([value, label]) => [value, label.split(" (")[0]])
);

export const EQUIPMENT_IMPORT_COLUMNS: ImportColumn[] = [
  { header: "Name", key: "name", required: true, example: "Tower crane", hint: "Required" },
  {
    header: "Category",
    key: "category",
    required: true,
    example: "Lifting",
    hint: `One of: ${Object.values(SHORT_CATEGORY_LABELS).join(", ")}`,
    parse: choice(SHORT_CATEGORY_LABELS),
  },
  { header: "Serial / reg. no.", key: "identifier", example: "TC-01", hint: "Optional" },
  {
    header: "Site",
    key: "site",
    example: "P-001",
    hint: "Optional project code (Administrative → Projects & sites)",
  },
  {
    header: "Last inspected",
    key: "lastInspectionDate",
    example: "2026-01-05",
    hint: "Optional date",
  },
  {
    header: "Next inspection due",
    key: "nextInspectionDate",
    required: true,
    example: "2027-01-05",
    hint: "Date (YYYY-MM-DD or DD/MM/YYYY)",
  },
  { header: "Notes", key: "notes", example: "", hint: "Optional" },
];

export function importEquipment(rows: Record<string, unknown>[]) {
  return api<{ imported: number }>("/equipment/import", { method: "POST", body: { rows } });
}
