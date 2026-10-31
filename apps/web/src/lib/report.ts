// A spreadsheet column: header and how to get the value
interface ReportColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  // Width in characters, defaults to the header length
  width?: number;
}

// One sheet, already turned into cells
export interface ReportSheet {
  name: string;
  widths: number[];
  data: (string | number | null)[][];
}

export function sheet<T>(name: string, rows: T[], columns: ReportColumn<T>[]): ReportSheet {
  return {
    name,
    widths: columns.map((c) => c.width ?? Math.max(12, c.header.length + 2)),
    data: [
      columns.map((c) => c.header),
      ...rows.map((row) => columns.map((c) => c.value(row) ?? null)),
    ],
  };
}

// Excel sheet names: max 31 chars, no \ / ? * [ ] :
const sheetName = (name: string) => name.replace(/[\\/?*[\]:]/g, "-").slice(0, 31);

const fileSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Builds the .xlsx in the browser and downloads it as <name>-<date>.xlsx
export async function downloadReport(name: string, sheets: ReportSheet[]) {
  // Only load the Excel library when someone downloads
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const date = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(
    sheets.map((s) => ({
      sheet: sheetName(s.name),
      data: s.data.map((row, i) =>
        i === 0 ? row.map((value) => ({ value: value ?? "", fontWeight: "bold" as const })) : row
      ),
      columns: s.widths.map((width) => ({ width })),
      stickyRowsCount: 1,
    }))
  ).toFile(`${fileSlug(name)}-${date}.xlsx`);
}

// "Yes" or "No"
export const yesNo = (value: unknown) => (value ? "Yes" : "No");
