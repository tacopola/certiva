import { downloadReport, sheet } from "./report";

// One column in an import template
export interface ImportColumn {
  header: string;
  // Field name sent to the API
  key: string;
  required?: boolean;
  // Shown in the instructions sheet, e.g. allowed values
  hint?: string;
  example: string;
  // Turns the cell text into the API value, e.g. "Work Permit" -> "work_permit"
  parse?: (text: string) => unknown;
}

// Template with one example row and an instructions sheet
export function downloadTemplate(name: string, columns: ImportColumn[]) {
  return downloadReport(`${name} import template`, [
    sheet(
      "Import",
      [null],
      columns.map((c) => ({
        header: c.header,
        value: () => c.example,
        width: Math.max(16, c.header.length + 4),
      }))
    ),
    sheet("How to fill", columns, [
      { header: "Column", value: (c) => c.header, width: 24 },
      { header: "Required", value: (c) => (c.required ? "Yes" : "No") },
      { header: "What to enter", value: (c) => c.hint ?? "Text", width: 70 },
    ]),
  ]);
}

const pad = (n: number) => String(n).padStart(2, "0");

// Excel date or text ("2026-01-31", "31/01/2026") -> "YYYY-MM-DD"
function cellText(value: unknown): string {
  if (value instanceof Date) {
    // Excel dates come in as UTC midnight
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  }
  const text = String(value ?? "").trim();
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // Singapore: day first
  return dmy ? `${dmy[3]}-${pad(Number(dmy[2]))}-${pad(Number(dmy[1]))}` : text;
}

export interface ParsedImport {
  rows: Record<string, unknown>[];
  errors: string[];
}

// Reads the first sheet. Row 1 must be the template's headers
export async function readImportFile(file: File, columns: ImportColumn[]): Promise<ParsedImport> {
  const { readSheet } = await import("read-excel-file/browser");
  const data = await readSheet(file);
  const [headerRow = [], ...body] = data;

  const indexOf = new Map(headerRow.map((h, i) => [cellText(h).toLowerCase(), i]));
  const missing = columns.filter((c) => c.required && !indexOf.has(c.header.toLowerCase()));
  if (missing.length) {
    return {
      rows: [],
      errors: [`Missing column(s): ${missing.map((c) => c.header).join(", ")}. Use the template.`],
    };
  }

  // Skip empty rows at the end (Excel often leaves some)
  const isBlank = (row: unknown[]) => row.every((cell) => cellText(cell) === "");
  while (body.length && isBlank(body[body.length - 1])) body.pop();

  const errors: string[] = [];
  const rows = body.map((row, i) => {
    if (isBlank(row)) errors.push(`Row ${i + 2} is empty — delete it.`);
    const record: Record<string, unknown> = {};
    for (const column of columns) {
      const index = indexOf.get(column.header.toLowerCase());
      const text = index === undefined ? "" : cellText(row[index]);
      if (text !== "") record[column.key] = column.parse ? column.parse(text) : text;
    }
    return record;
  });
  return { rows, errors };
}

// Label -> value for choice columns (case-insensitive).
// Unknown text is passed on so the API rejects it
export function choice(options: Record<string, string>) {
  const byLabel = new Map(
    Object.entries(options).flatMap(([value, label]) => [
      [label.toLowerCase(), value],
      [value.toLowerCase(), value],
    ])
  );
  return (text: string) => byLabel.get(text.toLowerCase()) ?? text;
}
