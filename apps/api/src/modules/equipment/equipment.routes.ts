import { Router } from "express";
import { requireDepartment } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as equipmentController from "./equipment.controller";

// Admin department
const router = Router();
router.use(requireDepartment("administrative"));

router.get("/", equipmentController.list);
router.get("/:id/file", equipmentController.downloadFile);
router.post("/", singleFileUpload, equipmentController.create);
router.post("/import", equipmentController.importMany);
router.patch("/:id", singleFileUpload, equipmentController.update);
router.delete("/:id", equipmentController.remove);

export default router;
