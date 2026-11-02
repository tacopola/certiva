import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import { teamSchema } from "./team.schema";
import * as teamService from "./team.service";

export async function list(_req: Request, res: Response) {
  res.json(await teamService.list());
}

export async function create(req: Request, res: Response) {
  res.status(201).json(await teamService.create(actorFrom(req), teamSchema.parse(req.body)));
}

export async function rename(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await teamService.rename(actorFrom(req), id, teamSchema.parse(req.body)));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await teamService.remove(actorFrom(req), id);
  res.status(204).end();
}
