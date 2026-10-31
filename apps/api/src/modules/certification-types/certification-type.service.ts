import { BadRequestError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as certificationTypeRepository from "./certification-type.repository";
import type {
  CreateCertificationTypeInput,
  UpdateCertificationTypeInput,
} from "./certification-type.schema";

export function list() {
  return certificationTypeRepository.list();
}

export async function create(actor: Actor, input: CreateCertificationTypeInput) {
  const certType = await certificationTypeRepository.create(input);
  await auditService.record(actor, {
    action: "certification_type.create",
    entityType: "certification_type",
    entityId: certType.id,
    summary: `Added certification type ${certType.name}`,
  });
  return certType;
}

export async function update(actor: Actor, id: number, input: UpdateCertificationTypeInput) {
  const certType = await certificationTypeRepository.update(id, input);
  if (!certType) throw new NotFoundError("Certification type not found");
  await auditService.record(actor, {
    action: "certification_type.update",
    entityType: "certification_type",
    entityId: id,
    summary: `Updated certification type ${certType.name}`,
  });
  return certType;
}

// Also deletes every record of this type
export async function remove(actor: Actor, id: number) {
  const existing = await certificationTypeRepository.findById(id);
  if (!existing || !(await certificationTypeRepository.remove(id))) {
    throw new NotFoundError("Certification type not found");
  }
  await auditService.record(actor, {
    action: "certification_type.delete",
    entityType: "certification_type",
    entityId: id,
    summary: `Deleted certification type ${existing.name} and all its records`,
  });
}

// Name and validity for a new record (its own override or the type's default)
export async function resolveForRecord(
  certificationId: number,
  customValidityMonths?: number | null
): Promise<{ name: string; validityMonths: number }> {
  const certType = await certificationTypeRepository.findById(certificationId);
  if (!certType) throw new BadRequestError("Invalid certificationId");
  return {
    name: certType.name,
    validityMonths: customValidityMonths ?? certType.validityMonths,
  };
}
