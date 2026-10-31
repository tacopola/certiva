import type { Request, Response } from "express";
import { importBodySchema } from "../../lib/import";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import {
  createEmployeeCertificateSchema,
  importEmployeeCertificateSchema,
  listEmployeeCertificatesQuerySchema,
} from "./employee-certificate.schema";
import * as employeeCertificateService from "./employee-certificate.service";

export async function list(req: Request, res: Response) {
  const query = listEmployeeCertificatesQuerySchema.parse(req.query);
  res.json(await employeeCertificateService.list(query));
}

export async function create(req: Request, res: Response) {
  const input = createEmployeeCertificateSchema.parse(req.body);
  const file = req.file && { originalName: req.file.originalname, buffer: req.file.buffer };
  res.status(201).json(await employeeCertificateService.create(actorFrom(req), input, file));
}

export async function importMany(req: Request, res: Response) {
  const { rows } = importBodySchema(importEmployeeCertificateSchema).parse(req.body);
  res.status(201).json(await employeeCertificateService.importMany(actorFrom(req), rows));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await employeeCertificateService.remove(actorFrom(req), id);
  res.status(204).end();
}

export async function downloadFile(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const { data, contentType, filename } = await employeeCertificateService.getFile(id);
  // Filename for the browser
  res.set("Content-Disposition", `inline; filename="${filename}"`);
  res.type(contentType).send(data);
}
