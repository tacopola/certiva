import { Router } from "express";
import { requireDepartment } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as companyCertificateController from "./company-certificate.controller";

// Admin department
const router = Router();
router.use(requireDepartment("administrative"));

router.get("/", companyCertificateController.list);
router.get("/:id/file", companyCertificateController.downloadFile);
router.post("/", singleFileUpload, companyCertificateController.create);
router.delete("/:id", companyCertificateController.remove);

export default router;
