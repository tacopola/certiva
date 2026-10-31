import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import { createCompanyCertificateSchema } from "./company-certificate.schema";
import * as companyCertificateService from "./company-certificate.service";

export async function list(_req: Request, res: Response) {
  res.json(await companyCertificateService.list());
}

export async function create(req: Request, res: Response) {
  const input = createCompanyCertificateSchema.parse(req.body);
  const file = req.file && { originalName: req.file.originalname, buffer: req.file.buffer };
  res.status(201).json(await companyCertificateService.create(actorFrom(req), input, file));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await companyCertificateService.remove(actorFrom(req), id);
  res.status(204).end();
}

export async function downloadFile(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const { data, contentType, filename } = await companyCertificateService.getFile(id);
  // Filename for the browser
  res.set("Content-Disposition", `inline; filename="${filename}"`);
  res.type(contentType).send(data);
}
