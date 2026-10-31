import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { env } from "../config/env";

// Uploaded file, not tied to multer
export interface UploadedFile {
  originalName: string;
  buffer: Buffer;
}

const MIME_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

// "Kumar Raj" -> "kumar-raj"
function slug(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

// Saves the file and returns its name, e.g. kumar-raj_csoc_a3f9c2.pdf.
// The random part stops two uploads overwriting each other
export async function saveUploadedFile(
  file: UploadedFile | undefined,
  nameParts: (string | null | undefined)[]
): Promise<string | null> {
  if (!file || file.buffer.length === 0) return null;
  await fs.mkdir(env.UPLOADS_DIR, { recursive: true });
  const base =
    nameParts
      .map((p) => slug(p ?? ""))
      .filter(Boolean)
      .join("_") || "file";
  const ext = path
    .extname(file.originalName)
    .toLowerCase()
    .replace(/[^.a-z0-9]/g, "")
    .slice(0, 10);
  const filename = `${base}_${crypto.randomBytes(3).toString("hex")}${ext}`;
  await fs.writeFile(path.join(env.UPLOADS_DIR, filename), file.buffer);
  return filename;
}

// Reads a saved file, or null if it's gone
export async function readUploadedFile(
  filename: string
): Promise<{ data: Buffer; contentType: string; filename: string } | null> {
  try {
    const name = path.basename(filename);
    const data = await fs.readFile(path.join(env.UPLOADS_DIR, name));
    const ext = path.extname(name).toLowerCase();
    return { data, contentType: MIME_TYPES[ext] ?? "application/octet-stream", filename: name };
  } catch {
    return null;
  }
}
