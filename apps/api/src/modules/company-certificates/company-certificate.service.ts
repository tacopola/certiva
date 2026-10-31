import { computeExpiryDate, computeStatus } from "../../lib/cert-expiry";
import { NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import { readUploadedFile, saveUploadedFile, type UploadedFile } from "../../lib/uploads";
import * as auditService from "../audit/audit.service";
import * as certificationTypeService from "../certification-types/certification-type.service";
import * as companyCertificateRepository from "./company-certificate.repository";
import type { CreateCompanyCertificateInput } from "./company-certificate.schema";

export async function list() {
  const records = await companyCertificateRepository.listWithCertification();
  // The saved status only updates daily, so work it out again here
  return records.map((r) => ({ ...r, status: computeStatus(r.expiryDate) }));
}

export async function create(
  actor: Actor,
  input: CreateCompanyCertificateInput,
  file?: UploadedFile
) {
  const certType = await certificationTypeService.resolveForRecord(
    input.certificationId,
    input.customValidityMonths
  );
  const expiryDate = computeExpiryDate(input.issueDate, certType.validityMonths);
  const fileUrl = await saveUploadedFile(file, ["company", certType.name]);

  const record = await companyCertificateRepository.create({
    ...input,
    expiryDate,
    fileUrl,
    status: computeStatus(expiryDate),
  });
  await auditService.record(actor, {
    action: "company_certificate.create",
    entityType: "company_certificate",
    entityId: record.id,
    summary: `Added company certificate #${record.id} (expires ${expiryDate})`,
  });
  return record;
}

export async function remove(actor: Actor, id: number) {
  if (!(await companyCertificateRepository.remove(id))) {
    throw new NotFoundError("Company certificate not found");
  }
  await auditService.record(actor, {
    action: "company_certificate.delete",
    entityType: "company_certificate",
    entityId: id,
    summary: `Deleted company certificate #${id}`,
  });
}

export async function getFile(id: number) {
  const record = await companyCertificateRepository.findById(id);
  const file = record?.fileUrl ? await readUploadedFile(record.fileUrl) : null;
  if (!file) throw new NotFoundError("File not found");
  return file;
}
