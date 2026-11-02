import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as userController from "./user.controller";

const router = Router();
router.use(requirePermission("users.manage"));

router.get("/", userController.list);
router.post("/", userController.create);
router.patch("/:id", userController.update);
router.post("/:id/activate", userController.activate);
router.post("/:id/deactivate", userController.deactivate);
router.post("/:id/send-password-reset", userController.sendPasswordReset);
router.post("/:id/resend-invite", userController.resendInvite);
router.post("/:id/reset-2fa", userController.resetTwoFactor);
router.delete("/:id", userController.remove);

export default router;
