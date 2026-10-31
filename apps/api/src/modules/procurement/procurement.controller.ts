import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import {
  createProcurementItemSchema,
  listProcurementQuerySchema,
  updateProcurementItemSchema,
} from "./procurement.schema";
import * as procurementService from "./procurement.service";

export async function list(req: Request, res: Response) {
  const query = listProcurementQuerySchema.parse(req.query);
  res.json(await procurementService.list(query));
}

export async function summary(_req: Request, res: Response) {
  res.json(await procurementService.summary());
}

export async function create(req: Request, res: Response) {
  const input = createProcurementItemSchema.parse(req.body);
  res.status(201).json(await procurementService.create(actorFrom(req), input));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateProcurementItemSchema.parse(req.body);
  res.json(await procurementService.update(actorFrom(req), id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await procurementService.remove(actorFrom(req), id);
  res.status(204).end();
}
