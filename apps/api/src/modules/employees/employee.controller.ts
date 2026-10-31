import type { Request, Response } from "express";
import { importBodySchema } from "../../lib/import";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import { currentTenant } from "../../middleware/tenant.middleware";
import {
  createEmployeeSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from "./employee.schema";
import * as employeeService from "./employee.service";

export async function list(req: Request, res: Response) {
  const query = listEmployeesQuerySchema.parse(req.query);
  res.json(await employeeService.list(query));
}

export async function getById(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await employeeService.getById(id));
}

export async function create(req: Request, res: Response) {
  const input = createEmployeeSchema.parse(req.body);
  res.status(201).json(await employeeService.create(actorFrom(req), input, currentTenant(req).id));
}

export async function importMany(req: Request, res: Response) {
  const { rows } = importBodySchema(createEmployeeSchema).parse(req.body);
  res.status(201).json(await employeeService.importMany(actorFrom(req), rows, currentTenant(req).id));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateEmployeeSchema.parse(req.body);
  res.json(await employeeService.update(actorFrom(req), id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await employeeService.remove(actorFrom(req), id);
  res.status(204).end();
}

export async function revealNric(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  res.json(await employeeService.revealNric(actorFrom(req), id));
}
