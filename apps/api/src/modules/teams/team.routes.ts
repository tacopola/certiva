import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as teamController from "./team.controller";

// Teams route reminders; managing them is part of managing users
const router = Router();
router.use(requirePermission("users.manage"));

router.get("/", teamController.list);
router.post("/", teamController.create);
router.patch("/:id", teamController.rename);
router.delete("/:id", teamController.remove);

export default router;
