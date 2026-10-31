import type { NextFunction, Request, Response } from "express";
import { DEPARTMENT_ROLES, type Department } from "../lib/departments";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import {
  SESSION_COOKIE,
  verifySessionToken,
  type Actor,
  type Role,
  type SessionUser,
} from "../lib/session";
import * as userRepository from "../modules/users/user.repository";
import { currentTenant } from "./tenant.middleware";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Set by authenticate
      user?: SessionUser;
    }
  }
}

// Checks the session cookie, which must belong to this host's tenant.
// The role is read from the DB so changes apply right away
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const session = verifySessionToken(req.cookies?.[SESSION_COOKIE], currentTenant(req).id);
  if (!session) throw new UnauthorizedError();
  const user = await userRepository.findById(session.id);
  if (!user || !user.active) throw new UnauthorizedError();
  req.user = { id: user.id, email: user.email, role: user.role };
  next();
}

// Only these roles (use after authenticate)
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) throw new ForbiddenError();
    next();
  };
}

// Only roles that can use this department
export function requireDepartment(department: Department) {
  return requireRole(...DEPARTMENT_ROLES[department]);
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
