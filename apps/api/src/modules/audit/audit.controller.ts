import type { Request, Response } from "express";
import { listAuditLogQuerySchema } from "./audit.schema";
import * as auditService from "./audit.service";

export async function list(req: Request, res: Response) {
  const query = listAuditLogQuerySchema.parse(req.query);
  res.json(await auditService.list(query));
}
