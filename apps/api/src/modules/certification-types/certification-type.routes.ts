import { Router } from "express";
import { requireDepartment, requireRole } from "../../middleware/auth.middleware";
import { STAFF_ROLES } from "../../lib/session";
import * as certificationTypeController from "./certification-type.controller";

// Admin dept edits these, all staff can read them
const router = Router();

router.get("/", requireRole(...STAFF_ROLES), certificationTypeController.list);
router.post("/", requireDepartment("administrative"), certificationTypeController.create);
router.patch("/:id", requireDepartment("administrative"), certificationTypeController.update);
router.delete("/:id", requireDepartment("administrative"), certificationTypeController.remove);

export default router;
