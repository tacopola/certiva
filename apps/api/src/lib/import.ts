import { z } from "zod";
import { BadRequestError } from "./errors";

// Import body: { rows: [...] }
export function importBodySchema<T extends z.ZodType>(row: T) {
  return z.object({ rows: z.array(row).min(1).max(2000) });
}

// Excel row number (row 1 is the header)
export const sheetRow = (index: number) => index + 2;

// One error that lists every bad row
export function rowErrors(errors: string[]): BadRequestError {
  const shown = errors.slice(0, 15).join("; ");
  const more = errors.length > 15 ? `; …and ${errors.length - 15} more` : "";
  return new BadRequestError(`Nothing was imported. ${shown}${more}`);
}
