import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as certificationTypeController from "./certification-type.controller";

// Tenant admins manage the catalog; anyone who works with records can read it
const router = Router();

router.get("/", requirePermission("records.read"), certificationTypeController.list);
router.post("/", requirePermission("compliance_types.manage"), certificationTypeController.create);
router.patch("/:id", requirePermission("compliance_types.manage"), certificationTypeController.update);
router.delete("/:id", requirePermission("compliance_types.manage"), certificationTypeController.remove);

export default router;
