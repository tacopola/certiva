import express, { type Router } from "express";
import cookieParser from "cookie-parser";
import { authenticate } from "./middleware/auth.middleware";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import { sameOriginOnly } from "./middleware/origin.middleware";
import { resolveTenant, tenantTransaction } from "./middleware/tenant.middleware";
import { isAdminHost } from "./lib/tenant-host";
import {
  adminRoutes,
  authenticateAdmin,
  authRoutes as adminAuthRoutes,
  platformTransaction,
} from "./modules/platform/platform.routes";
import authRoutes from "./modules/auth/auth.routes";
import userRoutes from "./modules/users/user.routes";
import employeeRoutes from "./modules/employees/employee.routes";
import certificationTypeRoutes from "./modules/certification-types/certification-type.routes";
import employeeCertificateRoutes from "./modules/employee-certificates/employee-certificate.routes";
import companyCertificateRoutes from "./modules/company-certificates/company-certificate.routes";
import projectRoutes from "./modules/projects/project.routes";
import equipmentRoutes from "./modules/equipment/equipment.routes";
import procurementRoutes from "./modules/procurement/procurement.routes";
import complianceRoutes from "./modules/compliance/compliance.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import auditRoutes from "./modules/audit/audit.routes";
import settingsRoutes from "./modules/settings/settings.routes";
import teamRoutes from "./modules/teams/team.routes";

// Signed-in modules. Every route in them declares a permission (tests/routes.test.ts)
export const MODULES: [string, Router][] = [
  ["/users", userRoutes],
  ["/teams", teamRoutes],
  ["/employees", employeeRoutes],
  ["/certification-types", certificationTypeRoutes],
  ["/employee-certificates", employeeCertificateRoutes],
  ["/company-certificates", companyCertificateRoutes],
  ["/projects", projectRoutes],
  ["/equipment", equipmentRoutes],
  ["/procurement", procurementRoutes],
  ["/compliance", complianceRoutes],
  ["/notifications", notificationRoutes],
  ["/audit-logs", auditRoutes],
  ["/settings", settingsRoutes],
];

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // behind nginx
  app.use(express.json({ limit: "2mb" })); // spreadsheet imports
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Tenant hosts (<subdomain>.<BASE_DOMAIN>)
  const api = express.Router();
  // Everything below runs as the host's tenant, in one RLS-scoped transaction
  api.use(sameOriginOnly, resolveTenant, tenantTransaction);
  api.use("/auth", authRoutes);
  // Everything below needs a logged-in user, and each route its permission
  api.use(authenticate);
  for (const [path, router] of MODULES) api.use(path, router);

  // The admin host (service admins), as certiva_platform. Never reaches tenant routes
  const admin = express.Router();
  admin.use(sameOriginOnly, platformTransaction);
  admin.use("/auth", adminAuthRoutes);
  admin.use(authenticateAdmin, adminRoutes);

  // The frontends are served by nginx, not here. The Host picks the router
  app.use("/api", (req, res, next) => (isAdminHost(req.headers.host) ? admin : api)(req, res, next));
  app.use(notFoundHandler);

  app.use(errorHandler);
  return app;
}
