import { SYSTEM_ROLES } from "@certiva/shared";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as authRepository from "../auth/auth.repository";
import * as authService from "../auth/auth.service";
import type { RequestContext } from "../auth/auth.service";
import * as teamRepository from "../teams/team.repository";
import * as userRepository from "./user.repository";
import type { CreateUserInput, UpdateUserInput } from "./user.schema";

export function list() {
  return userRepository.list();
}

async function getOrThrow(id: number) {
  const user = await userRepository.findById(id);
  if (!user) throw new NotFoundError("User not found");
  return user;
}

// Block changes that would leave the tenant without an active tenant admin
async function assertNotLastActiveAdmin(user: userRepository.PublicUser, change: string) {
  if (
    user.role === "tenant_admin" &&
    user.status === "active" &&
    (await userRepository.countActiveWithRole("tenant_admin")) <= 1
  ) {
    throw new ConflictError(`Can't ${change} the last active tenant admin`);
  }
}

// Team ids must be this tenant's teams (RLS hides the rest)
async function assertTeamsExist(ids: number[] | undefined) {
  if (!ids?.length) return;
  const known = new Set((await teamRepository.list()).map((t) => t.id));
  if (!ids.every((id) => known.has(id))) throw new BadRequestError("Unknown team");
}

async function teamNames(ids: number[]) {
  const byId = new Map((await teamRepository.list()).map((t) => [t.id, t.name]));
  return ids.map((id) => byId.get(id)).join(", ") || "none";
}

// A service admin's id is never a user id of the tenant
const isSelf = (actor: Actor, id: number) => !actor.platform && actor.id === id;

function label(user: { name: string; email: string }) {
  return `${user.name} <${user.email}>`;
}

// Creates the account as "invited" and emails the link to set a password.
// inviteSent: false means the email failed; "Resend invite" tries again
export async function create(actor: Actor, input: CreateUserInput, ctx: RequestContext) {
  if (await userRepository.emailTaken(input.email)) {
    throw new ConflictError("A user with this email already exists");
  }
  await assertTeamsExist(input.teamIds);
  const user = await userRepository.create({ ...input, status: "invited", passwordHash: null });
  const inviteSent = await authService.sendInvite(user, ctx);
  await auditService.record(actor, {
    action: "user.create",
    entityType: "user",
    entityId: user.id,
    summary: `Invited ${label(user)} as ${SYSTEM_ROLES[user.role].name}`,
  });
  return { ...user, inviteSent };
}

export async function resendInvite(actor: Actor, id: number, ctx: RequestContext) {
  const user = await getOrThrow(id);
  if (user.status !== "invited") throw new BadRequestError("This account has already been set up");
  const inviteSent = await authService.sendInvite(user, ctx);
  await auditService.record(actor, {
    action: "user.invite_resent",
    entityType: "user",
    entityId: id,
    summary: `Re-sent the invite to ${label(user)}`,
  });
  return { inviteSent };
}

export async function update(actor: Actor, id: number, input: UpdateUserInput) {
  const existing = await getOrThrow(id);
  const { role, teamIds, ...fields } = input;
  const roleChanged = role !== undefined && role !== existing.role;
  if (roleChanged) {
    if (isSelf(actor, id)) throw new BadRequestError("You can't change your own role");
    await assertNotLastActiveAdmin(existing, "change the role of");
  }
  if (fields.email && (await userRepository.emailTaken(fields.email, id))) {
    throw new ConflictError("A user with this email already exists");
  }
  await assertTeamsExist(teamIds);
  if (Object.keys(fields).length) await userRepository.update(id, fields);
  if (roleChanged) {
    await userRepository.setRole(id, role);
    // A new role means new permissions: sign them in again
    await authRepository.deleteUserSessions(id);
  }
  if (teamIds) await userRepository.setTeams(id, [...new Set(teamIds)]);
  const user = (await userRepository.findById(id))!;

  const changes = (["name", "email", "role"] as const)
    .filter((k) => input[k] !== undefined && input[k] !== existing[k])
    .map((k) => `${k} ${existing[k]} → ${user[k]}`);
  if (teamIds && user.teamIds.join() !== existing.teamIds.join()) {
    changes.push(`teams ${await teamNames(existing.teamIds)} → ${await teamNames(user.teamIds)}`);
  }
  if (changes.length) {
    await auditService.record(actor, {
      action: "user.update",
      entityType: "user",
      entityId: id,
      summary: `Updated ${label(user)}: ${changes.join(", ")}`,
    });
  }
  return user;
}

// Suspend (active = false) or reactivate. Suspending signs them out everywhere
export async function setActive(actor: Actor, id: number, active: boolean) {
  const existing = await getOrThrow(id);
  if (!active) {
    if (isSelf(actor, id)) throw new BadRequestError("You can't deactivate your own account");
    await assertNotLastActiveAdmin(existing, "deactivate");
  }
  // An invited account stays invited when reactivated: it still needs a password
  const hasPassword = Boolean((await userRepository.findByIdWithSecret(id))?.passwordHash);
  const status = active ? (hasPassword ? "active" : "invited") : "suspended";
  const user = (await userRepository.update(id, { status }))!;
  if (!active) await authRepository.deleteUserSessions(id);
  if (existing.status !== status) {
    await auditService.record(actor, {
      action: active ? "user.activate" : "user.deactivate",
      entityType: "user",
      entityId: id,
      summary: `${active ? "Reactivated" : "Deactivated"} ${label(user)}`,
    });
  }
  return user;
}

// Emails the user a reset link; admins never see or choose passwords
export async function sendPasswordReset(actor: Actor, id: number, ctx: RequestContext) {
  const user = await getOrThrow(id);
  if (user.status !== "active") throw new BadRequestError("Only active accounts can reset their password");
  const sent = await authService.sendPasswordReset(user, ctx);
  await auditService.record(actor, {
    action: "user.reset_password",
    entityType: "user",
    entityId: id,
    summary: `Sent a password reset link to ${label(user)}`,
  });
  return { sent };
}

export async function remove(actor: Actor, id: number) {
  const existing = await getOrThrow(id);
  if (isSelf(actor, id)) throw new BadRequestError("You can't delete your own account");
  await assertNotLastActiveAdmin(existing, "delete");
  await userRepository.remove(id);
  await auditService.record(actor, {
    action: "user.delete",
    entityType: "user",
    entityId: id,
    summary: `Deleted the account of ${label(existing)}`,
  });
}

// Lost phone: they set up 2FA again at their next sign-in. Ends their sessions
export async function resetTwoFactor(actor: Actor, id: number) {
  const existing = await getOrThrow(id);
  await userRepository.update(id, { totpSecret: null, totpEnabled: false, mfaLastStep: null });
  await authRepository.replaceRecoveryCodes(id, []);
  await authRepository.deleteUserSessions(id);
  await auditService.record(actor, {
    action: "user.reset_2fa",
    entityType: "user",
    entityId: id,
    summary: `Reset two-factor sign-in for ${label(existing)}`,
  });
}
