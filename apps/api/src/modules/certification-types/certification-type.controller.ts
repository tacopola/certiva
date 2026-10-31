import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import {
  createCertificationTypeSchema,
  updateCertificationTypeSchema,
} from "./certification-type.schema";
import * as certificationTypeService from "./certification-type.service";

export async function list(_req: Request, res: Response) {
  res.json(await certificationTypeService.list());
}

export async function create(req: Request, res: Response) {
  const input = createCertificationTypeSchema.parse(req.body);
  res.status(201).json(await certificationTypeService.create(actorFrom(req), input));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateCertificationTypeSchema.parse(req.body);
  res.json(await certificationTypeService.update(actorFrom(req), id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await certificationTypeService.remove(actorFrom(req), id);
  res.status(204).end();
}
