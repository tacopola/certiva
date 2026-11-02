import { SYSTEM_ROLES } from "@certiva/shared";

// A new tenant's system roles (rows for `roles`). Migration 0018 seeded the tenants
// that existed then; anything that creates a tenant inserts these
export const systemRoleRows = (tenantId: number) =>
  Object.entries(SYSTEM_ROLES).map(([key, role]) => ({
    tenantId,
    key,
    name: role.name,
    isSystem: true,
  }));
