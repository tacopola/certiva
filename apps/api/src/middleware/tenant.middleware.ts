import type { NextFunction, Request, Response } from "express";
import { withTenant } from "@certiva/db";
import { ForbiddenError, NotFoundError } from "../lib/errors";
import { subdomainOf } from "../lib/tenant-host";
import * as tenantRepository from "../modules/tenants/tenant.repository";
import type { Tenant } from "../modules/tenants/tenant.repository";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Set by resolveTenant
      tenant?: Tenant;
    }
  }
}

// The tenant comes from the subdomain. Uses the raw Host header, not
// req.hostname, which would trust a client-sent X-Forwarded-Host
export async function resolveTenant(req: Request, _res: Response, next: NextFunction) {
  const subdomain = subdomainOf(req.headers.host);
  const tenant = subdomain ? await tenantRepository.findBySubdomain(subdomain) : undefined;
  if (!tenant) throw new NotFoundError("Unknown tenant");
  if (tenant.status !== "active") {
    throw new ForbiddenError("This account is suspended. Contact support.");
  }
  req.tenant = tenant;
  next();
}

// The request's tenant (use after resolveTenant)
export function currentTenant(req: Request): Tenant {
  if (!req.tenant) throw new Error("resolveTenant must run first");
  return req.tenant;
}

// Tenant, IP and browser of the request, for services that email links or record sessions
export function requestContext(req: Request) {
  return { tenant: currentTenant(req), ip: req.ip, userAgent: req.get("user-agent") };
}

// Runs the rest of the request inside run(). The response is held until the
// transaction commits, so the browser's next request always sees what this one
// wrote. Error responses commit too, so failed sign-ins and lockouts are kept
export function heldTransaction(run: (req: Request, fn: () => Promise<void>) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const end = res.end.bind(res) as (...args: unknown[]) => Response;
    let endArgs: unknown[] = [];
    let responded!: () => void;
    const done = new Promise<void>((resolve) => (responded = resolve));
    res.end = ((...args: unknown[]) => {
      endArgs = args;
      responded();
      return res;
    }) as Response["end"];

    run(req, async () => {
      next();
      await done;
    })
      .then(() => end(...endArgs))
      .catch((err) => {
        // BEGIN or COMMIT failed: nothing was saved, so don't report success
        console.error(`[tx] ${req.method} ${req.originalUrl}`, err);
        res.end = end as Response["end"];
        if (res.headersSent) return end();
        res.removeHeader("Content-Length");
        res.removeHeader("ETag");
        res.status(500).json({ error: "Internal server error" });
      });
  };
}

// Tenant hosts: one transaction where RLS only sees this tenant
export const tenantTransaction = heldTransaction((req, fn) => withTenant(currentTenant(req).id, fn));
