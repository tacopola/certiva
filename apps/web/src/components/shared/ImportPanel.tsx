import { useRef, useState } from "react";
import { FileSpreadsheet, Upload, X } from "lucide-react";
import { Button } from "@certiva/ui/button";
import { ApiError, errorMessage } from "@certiva/ui/api";
import {
  downloadTemplate,
  readImportFile,
  type ImportColumn,
  type ParsedImport,
} from "@/lib/spreadsheetImport";

// "rows.3.email" -> "Row 5 (Email): ..."
function describeApiError(err: unknown, columns: ImportColumn[]): string[] {
  if (!(err instanceof ApiError) || err.details.length === 0) return [errorMessage(err)];
  return err.details.slice(0, 15).map((d) => {
    const [, index, key] = d.path.split(".");
    const header = columns.find((c) => c.key === key)?.header ?? key;
    return `Row ${Number(index) + 2}${header ? ` (${header})` : ""}: ${d.message}`;
  });
}

export function ImportButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="outline" onClick={onClick}>
      <Upload />
      Import
    </Button>
  );
}

// Download template, pick a filled .xlsx, preview, then import.
// The API imports all rows or none
export function ImportPanel({
  open,
  onClose,
  className = "",
  name,
  columns,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  className?: string;
  // e.g. "employees", used in the file name and messages
  name: string;
  columns: ImportColumn[];
  onImport: (rows: Record<string, unknown>[]) => Promise<{ imported: number }>;
}) {
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function reset() {
    setParsed(null);
    setErrors([]);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function handleFile(file: File | undefined) {
    setNotice(null);
    setErrors([]);
    setParsed(null);
    if (!file) return;
    try {
      const result = await readImportFile(file, columns);
      setParsed(result);
      setErrors(result.errors);
    } catch {
      setErrors(["Couldn't read that file. Save it as .xlsx (Excel) and try again."]);
    }
  }

  async function handleImport() {
    if (!parsed) return;
    setPending(true);
    setErrors([]);
    try {
      const { imported } = await onImport(parsed.rows);
      reset();
      setNotice(`Imported ${imported} ${name}.`);
    } catch (err) {
      setErrors(describeApiError(err, columns));
    } finally {
      setPending(false);
    }
  }

  if (!open) return null;

  const preview = parsed?.rows.slice(0, 5) ?? [];
  return (
    <div className={`space-y-3 rounded-md border border-primary/25 bg-accent/40 p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">Import {name} from Excel</p>
          <p className="text-xs text-muted-foreground">
            1. Download the template · 2. Fill one row per record · 3. Choose the file and import.
            If any row has a problem, nothing is imported.
          </p>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Close import"
          onClick={() => {
            reset();
            onClose();
          }}
        >
          <X />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="soft" onClick={() => downloadTemplate(name, columns)}>
          <FileSpreadsheet />
          Download template
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx"
          aria-label="Spreadsheet to import"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm"
        />
        {parsed && parsed.rows.length > 0 && parsed.errors.length === 0 && (
          <Button type="button" disabled={pending} onClick={handleImport}>
            {pending
              ? "Importing…"
              : `Import ${parsed.rows.length} row${parsed.rows.length === 1 ? "" : "s"}`}
          </Button>
        )}
      </div>

      {preview.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border bg-card">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                {columns.map((c) => (
                  <th key={c.key} className="px-2 py-1.5 font-semibold">
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.map((row, i) => (
                <tr key={i} className="border-b border-border last:border-0">
                  {columns.map((c) => (
                    <td key={c.key} className="px-2 py-1.5 text-foreground">
                      {String(row[c.key] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {parsed!.rows.length > preview.length && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              …and {parsed!.rows.length - preview.length} more row(s).
            </p>
          )}
        </div>
      )}

      {errors.length > 0 && (
        <ul className="space-y-1 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {notice && <p className="text-sm text-success">{notice}</p>}
    </div>
  );
}
