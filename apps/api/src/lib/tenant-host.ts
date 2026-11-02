import { env } from "../config/env";

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

// "acme.certiva.localhost:5173" -> "acme". null if the host isn't <one label>.<baseDomain>
export function subdomainOf(host: string | undefined, baseDomain = env.BASE_DOMAIN): string | null {
  const name = host?.toLowerCase().replace(/:\d+$/, "");
  const suffix = `.${baseDomain.toLowerCase()}`;
  if (!name?.endsWith(suffix)) return null;
  const label = name.slice(0, -suffix.length);
  return LABEL.test(label) ? label : null;
}

// Service admins use admin.<BASE_DOMAIN>; it can never be a tenant
export const ADMIN_SUBDOMAIN = "admin";

// Never tenants (target §4.2)
export const RESERVED_SUBDOMAINS = new Set([
  ADMIN_SUBDOMAIN,
  "api",
  "app",
  "www",
  "mail",
  "static",
  "assets",
  "status",
  "support",
  "docs",
  "auth",
  "login",
]);

export const isValidSubdomain = (label: string) => LABEL.test(label) && !RESERVED_SUBDOMAINS.has(label);

export const isAdminHost = (host: string | undefined) => subdomainOf(host) === ADMIN_SUBDOMAIN;

// Link to a tenant's app, from the tenant record (never from the request Host)
export function tenantUrl(subdomain: string): string {
  return env.TENANT_URL.replace("{subdomain}", subdomain);
}
