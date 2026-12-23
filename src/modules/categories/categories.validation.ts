import { z } from "zod";

export const categoryIdSchema = z
  .string()
  .uuid("Invalid category ID");

export const categoryListSchema = z
  .object({
    search: z.string().trim().max(100).default(""),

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

export const createCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name is required")
      .max(100, "Category name is too long"),

    description: z
      .string()
      .trim()
      .max(2000, "Description is too long")
      .nullable()
      .optional(),
  })
  .strict();

export const updateCategorySchema =
  createCategorySchema
    .partial()
    .refine(
      (data) => Object.keys(data).length > 0,
      "At least one field is required",
    );

export type CategoryListInput = z.infer<
  typeof categoryListSchema
>;

export type CreateCategoryInput = z.infer<
  typeof createCategorySchema
>;

export type UpdateCategoryInput = z.infer<
  typeof updateCategorySchema
>;