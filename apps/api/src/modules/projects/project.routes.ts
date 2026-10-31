import { Router } from "express";
import { requireDepartment, requireRole } from "../../middleware/auth.middleware";
import { STAFF_ROLES } from "../../lib/session";
import * as projectController from "./project.controller";

// Admin dept manages projects, all staff can read them
const router = Router();

router.get("/", requireRole(...STAFF_ROLES), projectController.list);
router.post("/", requireDepartment("administrative"), projectController.create);
router.patch("/:id", requireDepartment("administrative"), projectController.update);
router.delete("/:id", requireDepartment("administrative"), projectController.remove);
// Workers on the site
router.post("/:id/employees", requireDepartment("administrative"), projectController.addEmployee);
router.delete(
  "/:id/employees/:employeeId",
  requireDepartment("administrative"),
  projectController.removeEmployee
);

export default router;
