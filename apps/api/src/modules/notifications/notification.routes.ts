import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import { STAFF_ROLES } from "../../lib/session";
import * as notificationController from "./notification.controller";

const router = Router();
router.use(requireRole(...STAFF_ROLES));

router.get("/log", notificationController.listLog);

export default router;
