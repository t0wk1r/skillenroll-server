import { z } from "zod";

export const userIdSchema = z.string().uuid("Invalid user ID");

export const userListSchema = z
  .object({
    search: z.string().trim().max(150).default(""),

    role: z
      .enum(["ADMIN", "INSTRUCTOR", "STUDENT"])
      .optional(),

    status: z
      .enum(["ACTIVE", "BLOCKED"])
      .optional(),

    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(1),

    sort: z
      .enum([
        "newest",
        "oldest",
        "name_asc",
        "name_desc",
      ])
      .default("newest"),
  })
  .strict();

export const updateRoleSchema = z
  .object({
    role: z.enum(["INSTRUCTOR", "STUDENT"]),
  })
  .strict();

export const updateStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "BLOCKED"]),
  })
  .strict();

export type UserListInput = z.infer<typeof userListSchema>;

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export type UpdateStatusInput = z.infer<
  typeof updateStatusSchema
>;