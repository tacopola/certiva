import type { NextFunction, Request, Response } from "express";
import type { Permission } from "@certiva/shared";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import { SESSION_COOKIE, type Actor, type SessionUser } from "../lib/session";
import * as authService from "../modules/auth/auth.service";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Set by authenticate
      user?: SessionUser;
    }
  }
}

// Checks the session cookie against the sessions table (RLS: this tenant's only).
// The account and role are read fresh, so suspension and role changes apply right away
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const user = await authService.sessionUser(req.cookies?.[SESSION_COOKIE]);
  if (!user) throw new UnauthorizedError();
  req.user = user;
  next();
}

// Every route declares one (tests/routes.test.ts checks). The session, and so the
// permission, belongs to the request's tenant
export function requirePermission(permission: Permission) {
  return Object.assign(
    (req: Request, _res: Response, next: NextFunction) => {
      if (!req.user) throw new UnauthorizedError();
      if (!req.user.permissions.includes(permission)) throw new ForbiddenError();
      next();
    },
    { permission }
  );
}

// The logged-in user (use after authenticate)
export function currentUser(req: Request): SessionUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}

// User + IP, for the audit log
export function actorFrom(req: Request): Actor {
  return { ...currentUser(req), ip: req.ip };
}
