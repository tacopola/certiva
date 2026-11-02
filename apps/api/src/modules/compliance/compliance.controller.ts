import type { Request, Response } from "express";
import { currentUser } from "../../middleware/auth.middleware";
import { listComplianceItemsQuerySchema } from "./compliance.schema";
import * as complianceService from "./compliance.service";

export async function listItems(req: Request, res: Response) {
  const query = listComplianceItemsQuerySchema.parse(req.query);
  res.json(await complianceService.listItems(currentUser(req).permissions, query));
}

export async function summary(req: Request, res: Response) {
  res.json(await complianceService.summary(currentUser(req).permissions));
}
