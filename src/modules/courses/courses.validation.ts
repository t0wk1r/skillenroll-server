import { z } from "zod";

export const courseIdSchema = z
  .string()
  .uuid("Invalid course ID");

export const courseSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(255);

const courseStatusSchema = z.enum([
  "DRAFT",
  "PUBLISHED",
  "ARCHIVED",
]);

const priceSchema = z
  .string()
  .trim()
  .regex(
    /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/,
    "Enter a valid price with up to 2 decimal places",
  )
  .refine(
    (value) => Number(value) > 0,
    "Course price must be greater than zero",
  );

// ================================
// Public Course Listing
// ================================

export const publicCourseListSchema = z
  .object({
    search: z.string().trim().max(200).default(""),

    categoryId: z.string().uuid().optional(),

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
        "price_asc",
        "price_desc",
        "title_asc",
        "title_desc",
      ])
      .default("newest"),
  })
  .strict();

// ================================
// Management Course Listing
// ================================

export const managedCourseListSchema =
  publicCourseListSchema.extend({
    status: courseStatusSchema.optional(),
  });

// ================================
// Create Course
// ================================

export const createCourseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Course title is required")
      .max(200),

    categoryId: z.string().uuid("Invalid category"),

    description: z
      .string()
      .trim()
      .min(
        10,
        "Description must contain at least 10 characters",
      )
      .max(10000),

    duration: z
      .string()
      .trim()
      .max(100)
      .nullable()
      .optional(),

    price: priceSchema,

    status: courseStatusSchema.optional(),
  })
  .strict();

// ================================
// Update Course
// ================================

export const updateCourseSchema =
  createCourseSchema.partial().extend({
    removeThumbnail: z
      .union([
        z.boolean(),

        z
          .enum(["true", "false"])
          .transform((value) => value === "true"),
      ])
      .optional(),
  });

// ================================
// Type Definitions
// ================================

export type CourseListInput = z.infer<
  typeof managedCourseListSchema
>;

export type CreateCourseInput = z.infer<
  typeof createCourseSchema
>;

export type UpdateCourseInput = z.infer<
  typeof updateCourseSchema
>;