import type { Request, Response } from "express";
import { actorFrom } from "../../middleware/auth.middleware";
import { updateSettingsSchema } from "./settings.schema";
import * as settingsService from "./settings.service";

export async function get(_req: Request, res: Response) {
  res.json(await settingsService.get());
}

export async function update(req: Request, res: Response) {
  const input = updateSettingsSchema.parse(req.body);
  res.json(await settingsService.update(actorFrom(req), input));
}
