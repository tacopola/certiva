import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as complianceController from "./compliance.controller";

// Read-only. The summary is aggregate (viewers too); items depend on what you can see
const router = Router();
router.get("/summary", requirePermission("dashboard.read"), complianceController.summary);
router.get("/items", requirePermission("records.read"), complianceController.listItems);

export default router;
