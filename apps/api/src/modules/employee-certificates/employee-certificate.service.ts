import { computeExpiryDate, computeStatus } from "../../lib/cert-expiry";
import { BadRequestError, NotFoundError } from "../../lib/errors";
import { rowErrors, sheetRow } from "../../lib/import";
import type { Actor } from "../../lib/session";
import { readUploadedFile, saveUploadedFile, type UploadedFile } from "../../lib/uploads";
import * as auditService from "../audit/audit.service";
import * as certificationTypeRepository from "../certification-types/certification-type.repository";
import * as certificationTypeService from "../certification-types/certification-type.service";
import * as employeeRepository from "../employees/employee.repository";
import type { EmployeeType } from "../employees/employee.schema";
import * as employeeCertificateRepository from "./employee-certificate.repository";
import type {
  CreateEmployeeCertificateInput,
  ImportEmployeeCertificateRow,
} from "./employee-certificate.schema";

export async function list(filter: { employeeType?: EmployeeType; employeeId?: number }) {
  const records = await employeeCertificateRepository.listWithCertification(filter);
  // The saved status only updates daily, so work it out again here
  return records.map((r) => ({ ...r, status: computeStatus(r.expiryDate) }));
}

export async function create(
  actor: Actor,
  input: CreateEmployeeCertificateInput,
  file?: UploadedFile
) {
  const employee = await employeeRepository.findById(input.employeeId);
  if (!employee) throw new BadRequestError("Invalid employeeId");
  const certType = await certificationTypeService.resolveForRecord(
    input.certificationId,
    input.customValidityMonths
  );
  const expiryDate = computeExpiryDate(input.issueDate, certType.validityMonths);
  const fileUrl = await saveUploadedFile(file, [employee.name, certType.name]);

  const record = await employeeCertificateRepository.create({
    ...input,
    expiryDate,
    fileUrl,
    status: computeStatus(expiryDate),
  });
  await auditService.record(actor, {
    action: "employee_certificate.create",
    entityType: "employee_certificate",
    entityId: record.id,
    summary: `Added certificate for ${employee.name} (expires ${expiryDate})`,
  });
  return record;
}

export async function remove(actor: Actor, id: number) {
  const existing = await employeeCertificateRepository.findById(id);
  if (!existing || !(await employeeCertificateRepository.remove(id))) {
    throw new NotFoundError("Certification record not found");
  }
  await auditService.record(actor, {
    action: "employee_certificate.delete",
    entityType: "employee_certificate",
    entityId: id,
    summary: `Deleted certificate record #${id} (employee #${existing.employeeId})`,
  });
}

export async function getFile(id: number) {
  const record = await employeeCertificateRepository.findById(id);
  const file = record?.fileUrl ? await readUploadedFile(record.fileUrl) : null;
  if (!file) throw new NotFoundError("File not found");
  return file;
}

// Import from Excel, matching employees and types by name
export async function importMany(actor: Actor, rows: ImportEmployeeCertificateRow[]) {
  const [employees, certTypes] = await Promise.all([
    employeeRepository.list(),
    certificationTypeRepository.list(),
  ]);
  const byName = <T extends { name: string }>(items: T[]) => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      const key = item.name.trim().toLowerCase();
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return map;
  };
  const employeesByName = byName(employees);
  const typesByName = byName(certTypes);

  const errors: string[] = [];
  const values = rows.flatMap((row, i) => {
    const matches = employeesByName.get(row.employee.toLowerCase()) ?? [];
    const certType = typesByName.get(row.certification.toLowerCase())?.[0];
    if (matches.length !== 1) {
      errors.push(
        `Row ${sheetRow(i)}: ${matches.length ? `more than one employee is named` : `no employee named`} "${row.employee}"`
      );
    }
    if (!certType)
      errors.push(`Row ${sheetRow(i)}: no certification type named "${row.certification}"`);
    if (matches.length !== 1 || !certType) return [];

    const expiryDate = computeExpiryDate(
      row.issueDate,
      row.customValidityMonths ?? certType.validityMonths
    );
    return [
      {
        employeeId: matches[0].id,
        certificationId: certType.id,
        issueDate: row.issueDate,
        customValidityMonths: row.customValidityMonths,
        expiryDate,
        status: computeStatus(expiryDate),
      },
    ];
  });
  if (errors.length) throw rowErrors(errors);

  const created = await employeeCertificateRepository.createMany(values);
  await auditService.record(actor, {
    action: "employee_certificate.import",
    entityType: "employee_certificate",
    summary: `Imported ${created.length} employee certificates from a spreadsheet`,
  });
  return { imported: created.length };
}
