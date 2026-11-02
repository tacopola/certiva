import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as projectController from "./project.controller";

// Sites: anyone who works with records can read them
const router = Router();

router.get("/", requirePermission("records.read"), projectController.list);
router.post("/", requirePermission("units.manage"), projectController.create);
router.patch("/:id", requirePermission("units.manage"), projectController.update);
router.delete("/:id", requirePermission("units.manage"), projectController.remove);
// Workers on the site
router.post("/:id/employees", requirePermission("units.manage"), projectController.addEmployee);
router.delete(
  "/:id/employees/:employeeId",
  requirePermission("units.manage"),
  projectController.removeEmployee
);

export default router;
