import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as settingsRepository from "./settings.repository";
import type { UpdateSettingsInput } from "./settings.schema";

export function get() {
  return settingsRepository.get();
}

export async function update(actor: Actor, input: UpdateSettingsInput) {
  const before = await settingsRepository.get();
  const after = await settingsRepository.update(input);
  if (before.mfaPolicy !== after.mfaPolicy) {
    await auditService.record(actor, {
      action: "settings.update",
      entityType: "tenant_settings",
      summary: `MFA for admin and HR accounts: ${before.mfaPolicy} → ${after.mfaPolicy}`,
    });
  }
  return after;
}
