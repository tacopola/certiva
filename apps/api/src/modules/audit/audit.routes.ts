import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import * as auditController from "./audit.controller";

const router = Router();
router.use(requireRole("it"));

router.get("/", auditController.list);

export default router;
