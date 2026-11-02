import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as employeeController from "./employee.controller";

const router = Router();
router.get("/", requirePermission("employees.read"), employeeController.list);
router.get("/:id", requirePermission("employees.read"), employeeController.getById);
// Full NRIC/FIN (audited); everywhere else it is masked
router.get("/:id/nric", requirePermission("employees.read_sensitive"), employeeController.revealNric);
router.post("/", requirePermission("employees.write"), employeeController.create);
router.post("/import", requirePermission("employees.write"), employeeController.importMany);
router.patch("/:id", requirePermission("employees.write"), employeeController.update);
router.delete("/:id", requirePermission("employees.write"), employeeController.remove);

export default router;
