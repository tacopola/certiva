import type { NextFunction, Request, Response } from "express";
import { ForbiddenError } from "../lib/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// CSRF: SameSite cookies don't separate sibling subdomains (evil.<domain> and
// acme.<domain> are the same "site"), so a state-changing request from a browser
// must come from this exact host. Browsers send Origin on every such request;
// requests without one (curl, server-to-server) carry no ambient cookies to abuse
export function sameOriginOnly(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin !== undefined) {
    let host: string | null = null;
    try {
      host = new URL(origin).host;
    } catch {
      // "null" or garbage
    }
    if (host?.toLowerCase() !== req.headers.host?.toLowerCase()) {
      throw new ForbiddenError("Cross-site request blocked");
    }
  }
  next();
}
