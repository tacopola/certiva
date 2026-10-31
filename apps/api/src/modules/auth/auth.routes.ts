import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import * as authController from "./auth.controller";

const router = Router();

// Signing in
router.post("/login", authController.login); // admin + HR (main app)
router.post("/it-login", authController.itLogin); // IT portal
router.post("/mfa/verify", authController.verifyMfa); // then the authenticator code…
router.post("/mfa/recover", authController.recoverMfa); // …or a recovery code
router.post("/logout", authController.logout);
router.get("/me", authenticate, authController.me);

// Emailed links
router.post("/password/forgot", authController.forgotPassword);
router.post("/password/reset", authController.resetPassword);
router.post("/invite/accept", authController.acceptInvite);

// Account security (signed in)
router.get("/mfa", authenticate, authController.mfaStatus);
router.post("/mfa/setup", authenticate, authController.startMfaSetup);
router.post("/mfa/enable", authenticate, authController.enableMfa);
router.post("/mfa/recovery-codes", authenticate, authController.regenerateRecoveryCodes);
router.post("/mfa/disable", authenticate, authController.disableMfa);

export default router;
