import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.middleware";
import * as notificationService from "./notification.service";

export async function listLog(req: Request, res: Response) {
  res.json(await notificationService.listRecentlySent(currentUser(req).permissions));
}
