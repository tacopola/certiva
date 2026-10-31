import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import {
  addProjectEmployeeSchema,
  createProjectSchema,
  projectEmployeeParamsSchema,
  updateProjectSchema,
} from "./project.schema";
import * as projectService from "./project.service";

export async function list(_req: Request, res: Response) {
  res.json(await projectService.list());
}

export async function create(req: Request, res: Response) {
  const input = createProjectSchema.parse(req.body);
  res.status(201).json(await projectService.create(actorFrom(req), input));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateProjectSchema.parse(req.body);
  res.json(await projectService.update(actorFrom(req), id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await projectService.remove(actorFrom(req), id);
  res.status(204).end();
}

export async function addEmployee(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const { employeeId } = addProjectEmployeeSchema.parse(req.body);
  await projectService.addEmployee(actorFrom(req), id, employeeId);
  res.status(204).end();
}

export async function removeEmployee(req: Request, res: Response) {
  const { id, employeeId } = projectEmployeeParamsSchema.parse(req.params);
  await projectService.removeEmployee(actorFrom(req), id, employeeId);
  res.status(204).end();
}
