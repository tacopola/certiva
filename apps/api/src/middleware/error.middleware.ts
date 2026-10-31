import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import { isProduction } from "../config/env";
import { AppError, NotFoundError } from "../lib/errors";

const PG_UNIQUE_VIOLATION = "23505";
const PG_FOREIGN_KEY_VIOLATION = "23503";

// Postgres error code (from pg or Drizzle)
function pgErrorCode(err: unknown): string | undefined {
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  const code = typeof e?.code === "string" ? e.code : e?.cause?.code;
  return typeof code === "string" ? code : undefined;
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(new NotFoundError("Route not found"));
}

// Express needs all 4 args to treat this as an error handler
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Invalid input",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }

  if (err instanceof multer.MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({ error: err.message });
  }

  // Bad JSON in the body
  if ((err as { type?: string })?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON body" });
  }

  // DB constraints, e.g. two requests creating the same email at once
  const code = pgErrorCode(err);
  if (code === PG_UNIQUE_VIOLATION) {
    return res.status(409).json({ error: "A record with this value already exists" });
  }
  if (code === PG_FOREIGN_KEY_VIOLATION) {
    return res.status(400).json({ error: "Referenced record does not exist" });
  }

  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({
    error: isProduction ? "Internal server error" : String((err as Error)?.message ?? err),
  });
}
