import { BadRequestError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as teamRepository from "../teams/team.repository";
import * as settingsRepository from "./settings.repository";
import type { UpdateSettingsInput } from "./settings.schema";

export function get() {
  return settingsRepository.get();
}

const LABELS = {
  mfaPolicy: "MFA for users and viewers",
  employeeTeamId: "Reminders for employee items",
  companyTeamId: "Reminders for company items",
} as const;

export async function update(actor: Actor, input: UpdateSettingsInput) {
  const teams = new Map((await teamRepository.list()).map((t) => [t.id, t.name]));
  for (const id of [input.employeeTeamId, input.companyTeamId]) {
    if (id && !teams.has(id)) throw new BadRequestError("Unknown team");
  }
  const before = await settingsRepository.get();
  const after = await settingsRepository.update(input);
  const show = (key: keyof typeof LABELS, v: string | number | null) =>
    key === "mfaPolicy" ? v : v === null ? "everyone" : teams.get(v as number);
  const changes = (Object.keys(LABELS) as (keyof typeof LABELS)[])
    .filter((k) => before[k] !== after[k])
    .map((k) => `${LABELS[k]}: ${show(k, before[k])} → ${show(k, after[k])}`);
  if (changes.length) {
    await auditService.record(actor, {
      action: "settings.update",
      entityType: "tenant_settings",
      summary: changes.join("; "),
    });
  }
  return after;
}
