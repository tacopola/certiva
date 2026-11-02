import { db, setTenant } from "@certiva/db";
import { systemRoleRows } from "@certiva/db/roles";
import { roles, sessions, tenantSettings } from "@certiva/db/schema";
import { SYSTEM_ROLES } from "@certiva/shared";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as authService from "../auth/auth.service";
import type { Tenant } from "../tenants/tenant.repository";
import * as userRepository from "../users/user.repository";
import * as userService from "../users/user.service";
import type { CreateUserInput, UpdateUserInput } from "../users/user.schema";
import { audit, type AdminActor, type PlatformContext } from "./platform-auth.service";
import * as platformRepository from "./platform.repository";
import type { CreateTenantInput } from "./platform.schema";

// Tenant lifecycle and user management for service admins (target §6.1, §7).
// Runs in the request's certiva_platform transaction; work inside a tenant
// switches to it with setTenant, so RLS applies as on the tenant's own host

export function listTenants() {
  return platformRepository.listTenants();
}

export async function getTenant(id: number): Promise<Tenant> {
  const tenant = await platformRepository.findTenant(id);
  if (!tenant) throw new NotFoundError("Tenant not found");
  return tenant;
}

// One transaction (target §7.1): tenant, settings, system roles and the first
// tenant admin with an invite. Any failure leaves nothing behind
export async function createTenant(actor: AdminActor, input: CreateTenantInput, ctx: PlatformContext) {
  if (await platformRepository.subdomainTaken(input.subdomain)) {
    throw new ConflictError("That subdomain is taken");
  }
  const tenant = await platformRepository.createTenant({ name: input.name, subdomain: input.subdomain });
  await setTenant(tenant.id);
  await db.insert(tenantSettings).values({ mfaPolicy: input.mfaPolicy });
  await db.insert(roles).values(systemRoleRows(tenant.id));
  const admin = await userRepository.create({
    name: input.adminName,
    email: input.adminEmail,
    role: "tenant_admin",
    status: "invited",
    passwordHash: null,
  });
  // ponytail: emailed inside the transaction like tenant-host invites; moves after commit with Phase 2's worker
  const inviteSent = await authService.sendInvite(admin, { tenant, ...ctx });
  await audit(actor, {
    action: "tenant.create",
    tenantId: tenant.id,
    entityType: "tenant",
    entityId: tenant.id,
    summary: `Created tenant ${tenant.name} (${tenant.subdomain}) and invited ${admin.email} as tenant admin`,
  });
  return { tenant, inviteSent };
}

// Suspend: nobody can sign in, every session ends, reminders stop. Data is kept
export async function setStatus(actor: AdminActor, id: number, status: "active" | "suspended") {
  const existing = await getTenant(id);
  if (existing.status === status) return existing;
  const tenant = await platformRepository.setTenantStatus(id, status);
  if (status === "suspended") {
    await setTenant(id);
    await db.delete(sessions);
  }
  await audit(actor, {
    action: status === "suspended" ? "tenant.suspend" : "tenant.reactivate",
    tenantId: id,
    entityType: "tenant",
    entityId: id,
    summary: `${status === "suspended" ? "Suspended" : "Reactivated"} tenant ${tenant.name} (${tenant.subdomain})`,
  });
  return tenant;
}

// Users of one tenant. The tenant's own audit log records these too, with the
// service admin's email (actor_type platform_admin)

async function inTenant(id: number) {
  const tenant = await getTenant(id);
  await setTenant(id);
  return tenant;
}

const asActor = (actor: AdminActor): Actor => ({ ...actor, platform: true });

export async function listUsers(tenantId: number) {
  await inTenant(tenantId);
  return userService.list();
}

export async function inviteUser(actor: AdminActor, tenantId: number, input: CreateUserInput, ctx: PlatformContext) {
  const tenant = await inTenant(tenantId);
  const user = await userService.create(asActor(actor), input, { tenant, ...ctx });
  await audit(actor, {
    action: "tenant_user.create",
    tenantId,
    entityType: "user",
    entityId: user.id,
    summary: `Invited ${user.email} to ${tenant.name} as ${SYSTEM_ROLES[user.role].name}`,
  });
  return user;
}

export type UserAction = "update" | "activate" | "deactivate" | "resend-invite" | "reset-2fa";

const ACTION_SUMMARY: Record<UserAction, string> = {
  update: "Updated",
  activate: "Reactivated",
  deactivate: "Deactivated",
  "resend-invite": "Re-sent the invite to",
  "reset-2fa": "Reset two-factor sign-in for",
};

export async function changeUser(
  actor: AdminActor,
  tenantId: number,
  userId: number,
  action: UserAction,
  ctx: PlatformContext,
  input: UpdateUserInput = {}
) {
  const tenant = await inTenant(tenantId);
  const as = asActor(actor);
  const result = await (async () => {
    switch (action) {
      case "update":
        if (!Object.keys(input).length) throw new BadRequestError("Nothing to update");
        return userService.update(as, userId, input);
      case "activate":
        return userService.setActive(as, userId, true);
      case "deactivate":
        return userService.setActive(as, userId, false);
      case "resend-invite":
        return userService.resendInvite(as, userId, { tenant, ...ctx });
      case "reset-2fa":
        return userService.resetTwoFactor(as, userId);
    }
  })();
  const user = await userRepository.findById(userId);
  await audit(actor, {
    action: `tenant_user.${action.replace("-", "_")}`,
    tenantId,
    entityType: "user",
    entityId: userId,
    summary: `${ACTION_SUMMARY[action]} ${user?.email ?? `user ${userId}`} in ${tenant.name}`,
  });
  return result ?? { ok: true };
}
