import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as settingsController from "./settings.controller";

const router = Router();
router.use(requirePermission("settings.manage"));

router.get("/", settingsController.get);
router.patch("/", settingsController.update);

export default router;
