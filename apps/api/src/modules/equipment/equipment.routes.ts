import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as equipmentController from "./equipment.controller";

const router = Router();
router.get("/", requirePermission("assets.read"), equipmentController.list);
router.get("/:id/file", requirePermission("documents.read"), equipmentController.downloadFile);
router.post("/", requirePermission("assets.write"), singleFileUpload, equipmentController.create);
router.post("/import", requirePermission("assets.write"), equipmentController.importMany);
router.patch("/:id", requirePermission("assets.write"), singleFileUpload, equipmentController.update);
router.delete("/:id", requirePermission("assets.write"), equipmentController.remove);

export default router;
