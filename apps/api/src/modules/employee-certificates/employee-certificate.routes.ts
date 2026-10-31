import { Router } from "express";
import { requireDepartment } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as employeeCertificateController from "./employee-certificate.controller";

// HR department
const router = Router();
router.use(requireDepartment("hr"));

router.get("/", employeeCertificateController.list);
router.get("/:id/file", employeeCertificateController.downloadFile);
router.post("/", singleFileUpload, employeeCertificateController.create);
router.post("/import", employeeCertificateController.importMany);
router.delete("/:id", employeeCertificateController.remove);

export default router;
