import { Router } from "express";
import { requireDepartment } from "../../middleware/auth.middleware";
import * as employeeController from "./employee.controller";

const router = Router();
router.use(requireDepartment("hr"));

router.get("/", employeeController.list);
router.get("/:id", employeeController.getById);
// Full NRIC/FIN (audited); everywhere else it is masked
router.get("/:id/nric", employeeController.revealNric);
router.post("/", employeeController.create);
router.post("/import", employeeController.importMany);
router.patch("/:id", employeeController.update);
router.delete("/:id", employeeController.remove);

export default router;
