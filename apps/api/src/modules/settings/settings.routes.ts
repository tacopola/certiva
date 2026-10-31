import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import * as settingsController from "./settings.controller";

// Tenant settings: IT only
const router = Router();
router.use(requireRole("it"));

router.get("/", settingsController.get);
router.patch("/", settingsController.update);

export default router;
