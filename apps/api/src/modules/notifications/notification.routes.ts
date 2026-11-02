import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as notificationController from "./notification.controller";

const router = Router();
router.use(requirePermission("records.read"));

router.get("/log", notificationController.listLog);

export default router;
