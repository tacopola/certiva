import { z } from "zod";
import { optionalIsoDate, optionalText } from "../../lib/validation";

const projectStatusSchema = z.enum(["active", "on_hold", "completed"]);

export const createProjectSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(255),
  location: optionalText(),
  client: optionalText(),
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
  status: projectStatusSchema.default("active"),
});

export const updateProjectSchema = createProjectSchema.partial();

export const projectEmployeeParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  employeeId: z.coerce.number().int().positive(),
});

export const addProjectEmployeeSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
