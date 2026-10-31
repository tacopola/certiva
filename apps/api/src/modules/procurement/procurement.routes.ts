import { Router } from "express";
import { requireDepartment } from "../../middleware/auth.middleware";
import * as procurementController from "./procurement.controller";

const router = Router();
router.use(requireDepartment("procurement"));

router.get("/", procurementController.list);
router.get("/summary", procurementController.summary);
router.post("/", procurementController.create);
router.patch("/:id", procurementController.update);
router.delete("/:id", procurementController.remove);

export default router;
