import bcrypt from "bcryptjs";
import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as userRepository from "./user.repository";
import type { CreateUserInput, UpdateUserInput } from "./user.schema";

const BCRYPT_ROUNDS = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function list() {
  return userRepository.list();
}

async function getOrThrow(id: number) {
  const user = await userRepository.findById(id);
  if (!user) throw new NotFoundError("User not found");
  return user;
}

// Block changes that would leave no active IT account
async function assertNotLastActiveIt(user: userRepository.PublicUser, change: string) {
  if (user.role === "it" && user.active && (await userRepository.countActiveWithRole("it")) <= 1) {
    throw new ConflictError(`Can't ${change} the last active IT account`);
  }
}

function label(user: { name: string; email: string }) {
  return `${user.name} <${user.email}>`;
}

export async function create(actor: Actor, input: CreateUserInput) {
  const { password, ...rest } = input;
  if (await userRepository.emailTaken(rest.email)) {
    throw new ConflictError("A user with this email already exists");
  }
  const user = await userRepository.create({ ...rest, passwordHash: await hashPassword(password) });
  await auditService.record(actor, {
    action: "user.create",
    entityType: "user",
    entityId: user.id,
    summary: `Created ${user.role} account ${label(user)}`,
  });
  return user;
}

export async function update(actor: Actor, id: number, input: UpdateUserInput) {
  const existing = await getOrThrow(id);
  if (input.role && input.role !== existing.role) {
    if (id === actor.id) throw new BadRequestError("You can't change your own role");
    await assertNotLastActiveIt(existing, "change the role of");
  }
  if (input.email && (await userRepository.emailTaken(input.email, id))) {
    throw new ConflictError("A user with this email already exists");
  }
  const user = (await userRepository.update(id, input))!;

  const changes = (["name", "email", "role"] as const)
    .filter((k) => input[k] !== undefined && input[k] !== existing[k])
    .map((k) => `${k} ${existing[k]} → ${user[k]}`);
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

export async function setActive(actor: Actor, id: number, active: boolean) {
  const existing = await getOrThrow(id);
  if (!active) {
    if (id === actor.id) throw new BadRequestError("You can't deactivate your own account");
    await assertNotLastActiveIt(existing, "deactivate");
  }
  const user = (await userRepository.update(id, { active }))!;
  if (existing.active !== active) {
    await auditService.record(actor, {
      action: active ? "user.activate" : "user.deactivate",
      entityType: "user",
      entityId: id,
      summary: `${active ? "Reactivated" : "Deactivated"} ${label(user)}`,
    });
  }
  return user;
}

export async function resetPassword(actor: Actor, id: number, password: string) {
  const existing = await getOrThrow(id);
  await userRepository.update(id, { passwordHash: await hashPassword(password) });
  await auditService.record(actor, {
    action: "user.reset_password",
    entityType: "user",
    entityId: id,
    summary: `Reset password for ${label(existing)}`,
  });
}

export async function remove(actor: Actor, id: number) {
  const existing = await getOrThrow(id);
  if (id === actor.id) throw new BadRequestError("You can't delete your own account");
  await assertNotLastActiveIt(existing, "delete");
  await userRepository.remove(id);
  await auditService.record(actor, {
    action: "user.delete",
    entityType: "user",
    entityId: id,
    summary: `Deleted ${existing.role} account ${label(existing)}`,
  });
}

// Lost phone: they set up 2FA again at their next login
export async function resetTwoFactor(actor: Actor, id: number) {
  const existing = await getOrThrow(id);
  await userRepository.update(id, { totpSecret: null, totpEnabled: false });
  await auditService.record(actor, {
    action: "user.reset_2fa",
    entityType: "user",
    entityId: id,
    summary: `Reset two-factor sign-in for ${label(existing)}`,
  });
}
