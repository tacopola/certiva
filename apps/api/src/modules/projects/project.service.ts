import { BadRequestError, ConflictError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as employeeRepository from "../employees/employee.repository";
import * as projectRepository from "./project.repository";
import type { CreateProjectInput, UpdateProjectInput } from "./project.schema";

export async function list() {
  const rows = await projectRepository.listWithStats();
  return rows.map(({ project, ...stats }) => ({ ...project, ...stats }));
}

function assertDateOrder(startDate: string | null, endDate: string | null) {
  if (startDate && endDate && endDate < startDate) {
    throw new BadRequestError("End date can't be before the start date");
  }
}

export async function create(actor: Actor, input: CreateProjectInput) {
  assertDateOrder(input.startDate, input.endDate);
  if (await projectRepository.codeTaken(input.code)) {
    throw new ConflictError(`Project code ${input.code} is already in use`);
  }
  const project = await projectRepository.create(input);
  await auditService.record(actor, {
    action: "project.create",
    entityType: "project",
    entityId: project.id,
    summary: `Created project ${project.code} — ${project.name}`,
  });
  return project;
}

export async function update(actor: Actor, id: number, input: UpdateProjectInput) {
  const existing = await projectRepository.findById(id);
  if (!existing) throw new NotFoundError("Project not found");
  assertDateOrder(
    input.startDate !== undefined ? input.startDate : existing.startDate,
    input.endDate !== undefined ? input.endDate : existing.endDate
  );
  if (input.code && (await projectRepository.codeTaken(input.code, id))) {
    throw new ConflictError(`Project code ${input.code} is already in use`);
  }
  const project = (await projectRepository.update(id, input))!;
  await auditService.record(actor, {
    action: "project.update",
    entityType: "project",
    entityId: id,
    summary: `Updated project ${project.code} — ${project.name}`,
  });
  return project;
}

// Workers and equipment on the site are unassigned, not deleted
export async function remove(actor: Actor, id: number) {
  const existing = await projectRepository.findById(id);
  if (!existing || !(await projectRepository.remove(id))) {
    throw new NotFoundError("Project not found");
  }
  await auditService.record(actor, {
    action: "project.delete",
    entityType: "project",
    entityId: id,
    summary: `Deleted project ${existing.code} — ${existing.name}`,
  });
}

async function projectAndEmployee(projectId: number, employeeId: number) {
  const [project, employee] = await Promise.all([
    projectRepository.findById(projectId),
    employeeRepository.findById(employeeId),
  ]);
  if (!project) throw new NotFoundError("Project not found");
  if (!employee) throw new BadRequestError("Invalid employeeId");
  return { project, employee };
}

// Add an employee to this project
export async function addEmployee(actor: Actor, projectId: number, employeeId: number) {
  const { project, employee } = await projectAndEmployee(projectId, employeeId);
  if (!(await projectRepository.addEmployee(projectId, employeeId))) {
    throw new ConflictError(`${employee.name} is already on ${project.code}`);
  }
  await auditService.record(actor, {
    action: "project.assign",
    entityType: "project",
    entityId: projectId,
    summary: `Assigned ${employee.name} to ${project.code}`,
  });
}

export async function removeEmployee(actor: Actor, projectId: number, employeeId: number) {
  const { project, employee } = await projectAndEmployee(projectId, employeeId);
  if (!(await projectRepository.removeEmployee(projectId, employeeId))) {
    throw new NotFoundError(`${employee.name} is not on ${project.code}`);
  }
  await auditService.record(actor, {
    action: "project.unassign",
    entityType: "project",
    entityId: projectId,
    summary: `Removed ${employee.name} from ${project.code}`,
  });
}
