import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import { requestContext } from "../../middleware/tenant.middleware";
import { createUserSchema, updateUserSchema } from "./user.schema";
import * as userService from "./user.service";

export async function list(_req: Request, res: Response) {
  res.json(await userService.list());
}

export async function create(req: Request, res: Response) {
  const input = createUserSchema.parse(req.body);
  res.status(201).json(await userService.create(actorFrom(req), input, requestContext(req)));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateUserSchema.parse(req.body);
  res.json(await userService.update(actorFrom(req), id, input));
}

export async function activate(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await userService.setActive(actorFrom(req), id, true));
}

export async function deactivate(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await userService.setActive(actorFrom(req), id, false));
}

export async function resendInvite(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await userService.resendInvite(actorFrom(req), id, requestContext(req)));
}

export async function sendPasswordReset(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await userService.sendPasswordReset(actorFrom(req), id, requestContext(req)));
}

export async function resetTwoFactor(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await userService.resetTwoFactor(actorFrom(req), id);
  res.status(204).end();
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await userService.remove(actorFrom(req), id);
  res.status(204).end();
}
