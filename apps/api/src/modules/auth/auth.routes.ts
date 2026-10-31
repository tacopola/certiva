import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import * as authController from "./auth.controller";

const router = Router();

router.post("/login", authController.login); // admin + HR (main app)
router.post("/it-login", authController.itLogin); // IT portal: password…
router.post("/it-login/verify", authController.itVerify); // then the 2FA code
router.post("/logout", authController.logout);
router.get("/me", authenticate, authController.me);

export default router;
