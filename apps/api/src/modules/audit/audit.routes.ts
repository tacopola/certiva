import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as auditController from "./audit.controller";

const router = Router();
router.use(requirePermission("audit.read"));

router.get("/", auditController.list);

export default router;
