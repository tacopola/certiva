import { Router, type NextFunction, type Request, type Response } from "express";
import { withPlatform } from "@certiva/db";
import { BadRequestError, UnauthorizedError } from "../../lib/errors";
import { ADMIN_SESSION_COOKIE, clearCookieOptions, sessionCookieOptions } from "../../lib/session";
import { idParamsSchema } from "../../lib/validation";
import { heldTransaction } from "../../middleware/tenant.middleware";
import { codeSchema, loginSchema } from "../auth/auth.schema";
import { createUserSchema, updateUserSchema } from "../users/user.schema";
import * as platformAuth from "./platform-auth.service";
import * as platformRepository from "./platform.repository";
import * as tenantsService from "./platform-tenants.service";
import { auditQuerySchema, createTenantSchema, tenantUserParamsSchema } from "./platform.schema";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Set by authenticateAdmin (admin host only)
      admin?: { id: number; name: string; email: string };
    }
  }
}

// The admin host (admin.<BASE_DOMAIN>). Tenant hosts never reach these routes,
// and these never reach tenant routes (app.ts picks the router by Host)

// Every request is one certiva_platform transaction
export const platformTransaction = heldTransaction((_req, fn) => withPlatform(fn));

const token = (req: Request): string | undefined => req.cookies?.[ADMIN_SESSION_COOKIE];
const ctxOf = (req: Request) => ({ ip: req.ip, userAgent: req.get("user-agent") });

function actor(req: Request) {
  if (!req.admin) throw new UnauthorizedError();
  return { id: req.admin.id, email: req.admin.email, ip: req.ip };
}

export async function authenticateAdmin(req: Request, _res: Response, next: NextFunction) {
  const admin = await platformAuth.sessionAdmin(token(req));
  if (!admin) throw new UnauthorizedError();
  req.admin = admin;
  next();
}

// Sign-in: password, then always a TOTP code
export const authRoutes = Router();

authRoutes.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) throw new BadRequestError("Enter a valid email and password.");
  const { token: sessionToken, ...step } = await platformAuth.signIn(parsed.data, ctxOf(req), token(req));
  res.cookie(ADMIN_SESSION_COOKIE, sessionToken, sessionCookieOptions);
  res.json(step);
});

authRoutes.post("/mfa/verify", async (req, res) => {
  const parsed = codeSchema.safeParse(req.body);
  if (!parsed.success) throw new BadRequestError("Enter the 6-digit code from your authenticator app.");
  const result = await platformAuth.verifyMfa(token(req), parsed.data.code, ctxOf(req));
  res.cookie(ADMIN_SESSION_COOKIE, result.token, sessionCookieOptions);
  res.json(result.admin);
});

authRoutes.post("/logout", async (req, res) => {
  await platformAuth.signOut(token(req), ctxOf(req));
  res.clearCookie(ADMIN_SESSION_COOKIE, clearCookieOptions);
  res.status(204).end();
});

authRoutes.get("/me", authenticateAdmin, (req, res) => {
  res.json(req.admin);
});

// Signed in (authenticateAdmin runs first, in app.ts)
export const adminRoutes = Router();

adminRoutes.get("/tenants", async (_req, res) => {
  res.json(await tenantsService.listTenants());
});

adminRoutes.post("/tenants", async (req, res) => {
  const input = createTenantSchema.parse(req.body);
  res.status(201).json(await tenantsService.createTenant(actor(req), input, ctxOf(req)));
});

adminRoutes.get("/tenants/:id", async (req, res) => {
  res.json(await tenantsService.getTenant(idParamsSchema.parse(req.params).id));
});

for (const [path, status] of [
  ["suspend", "suspended"],
  ["reactivate", "active"],
] as const) {
  adminRoutes.post(`/tenants/:id/${path}`, async (req, res) => {
    res.json(await tenantsService.setStatus(actor(req), idParamsSchema.parse(req.params).id, status));
  });
}

adminRoutes.get("/tenants/:id/users", async (req, res) => {
  res.json(await tenantsService.listUsers(idParamsSchema.parse(req.params).id));
});

adminRoutes.post("/tenants/:id/users", async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  const input = createUserSchema.parse(req.body);
  res.status(201).json(await tenantsService.inviteUser(actor(req), id, input, ctxOf(req)));
});

adminRoutes.patch("/tenants/:id/users/:userId", async (req, res) => {
  const { id, userId } = tenantUserParamsSchema.parse(req.params);
  const input = updateUserSchema.parse(req.body);
  res.json(await tenantsService.changeUser(actor(req), id, userId, "update", ctxOf(req), input));
});

for (const action of ["activate", "deactivate", "resend-invite", "reset-2fa"] as const) {
  adminRoutes.post(`/tenants/:id/users/:userId/${action}`, async (req, res) => {
    const { id, userId } = tenantUserParamsSchema.parse(req.params);
    res.json(await tenantsService.changeUser(actor(req), id, userId, action, ctxOf(req)));
  });
}

adminRoutes.get("/audit-logs", async (req, res) => {
  const { limit, offset } = auditQuerySchema.parse(req.query);
  res.json(await platformRepository.listAudit(limit, offset));
});
