import { randomUUID } from "node:crypto";

import { prisma } from "../../config/database.js";

import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../utils/api-error.js";

import {
  saveCourseThumbnail,
  deleteCourseThumbnail,
} from "../../utils/course-image.js";

import type {
  CourseListInput,
  CreateCourseInput,
  UpdateCourseInput,
} from "./courses.validation.js";

const PAGE_SIZE = 10;

// ================================
// Public Course Fields
// ================================

const publicCourseSelect = {
  id: true,
  title: true,
  slug: true,
  description: true,
  thumbnailUrl: true,
  duration: true,
  price: true,
  status: true,
  categoryId: true,
  instructorId: true,
  createdAt: true,
  updatedAt: true,

  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },

  instructor: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
    },
  },
} as const;

// ================================
// Management Course Fields
// ================================

const managedCourseSelect = {
  ...publicCourseSelect,

  _count: {
    select: {
      enrollments: true,
    },
  },
} as const;

type CourseScope =
  | { type: "public" }
  | { type: "admin" }
  | {
      type: "instructor";
      instructorId: string;
    };

// ================================
// Generate Course Slug
// ================================

function generateCourseSlug(title: string) {
  const base = Array.from(
    title
      .normalize("NFKC")
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
      .replace(/^-+|-+$/g, ""),
  )
    .slice(0, 180)
    .join("");

  return `${base || "course"}-${randomUUID().slice(0, 8)}`;
}

// ================================
// Image Cleanup
// ================================

async function cleanupImage(
  thumbnailUrl?: string | null,
): Promise<void> {
  try {
    await deleteCourseThumbnail(thumbnailUrl);
  } catch (error) {
    console.error(
      "Course thumbnail cleanup failed:",
      error,
    );
  }
}

// ================================
// Database Error Handler
// ================================

function handleCourseError(
  error: unknown,
  foreignKeyMessage = "Invalid course category",
): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError
  ) {
    if (error.code === "P2002") {
      throw new ApiError(
        409,
        "Course conflict. Please try again.",
      );
    }

    if (error.code === "P2003") {
      throw new ApiError(
        409,
        foreignKeyMessage,
      );
    }

    if (error.code === "P2025") {
      throw new ApiError(
        404,
        "Course not found or not accessible",
      );
    }
  }

  throw error;
}

// ================================
// List Courses
// ================================

export async function listCourses(
  input: CourseListInput,
  scope: CourseScope,
) {
  const where: Prisma.CourseWhereInput = {};

  // Only published courses from active instructors
  if (scope.type === "public") {
    where.status = "PUBLISHED";

    where.instructor = {
      role: "INSTRUCTOR",
      status: "ACTIVE",
    };
  }

  // Instructor ownership
  if (scope.type === "instructor") {
    where.instructorId = scope.instructorId;
  }

  // Status filter
  if (
    scope.type !== "public" &&
    input.status
  ) {
    where.status = input.status;
  }

  // Search
  if (input.search) {
    where.OR = [
      {
        title: {
          contains: input.search,
          mode: "insensitive",
        },
      },
      {
        description: {
          contains: input.search,
          mode: "insensitive",
        },
      },
    ];
  }

  // Category filter
  if (input.categoryId) {
    where.categoryId = input.categoryId;
  }

  // Sorting
  const sorting: Record<
    CourseListInput["sort"],
    Prisma.CourseOrderByWithRelationInput
  > = {
    newest: { createdAt: "desc" },
    oldest: { createdAt: "asc" },
    price_asc: { price: "asc" },
    price_desc: { price: "desc" },
    title_asc: { title: "asc" },
    title_desc: { title: "desc" },
  };

  const [courses, total] = await Promise.all([
    prisma.course.findMany({
      where,

      select:
        scope.type === "public"
          ? publicCourseSelect
          : managedCourseSelect,

      orderBy: [
        sorting[input.sort],
        { id: "asc" },
      ],

      skip: (input.page - 1) * PAGE_SIZE,

      take: PAGE_SIZE,
    }),

    prisma.course.count({
      where,
    }),
  ]);

  return {
    courses: courses.map((course) => ({
      ...course,
      price: course.price.toString(),
    })),

    meta: {
      page: input.page,
      limit: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    },
  };
}

// ================================
// Public Course Details
// ================================

export async function getPublishedCourse(
  slug: string,
) {
  const course = await prisma.course.findFirst({
    where: {
      slug,

      status: "PUBLISHED",

      instructor: {
        role: "INSTRUCTOR",
        status: "ACTIVE",
      },
    },

    select: publicCourseSelect,
  });

  if (!course) {
    throw new ApiError(
      404,
      "Course not found",
    );
  }

  return {
    ...course,
    price: course.price.toString(),
  };
}

// ================================
// Instructor Course Details
// ================================

export async function getOwnedCourse(
  id: string,
  instructorId: string,
) {
  const course = await prisma.course.findFirst({
    where: {
      id,
      instructorId,
    },

    select: managedCourseSelect,
  });

  if (!course) {
    throw new ApiError(
      404,
      "Course not found or not accessible",
    );
  }

  return {
    ...course,
    price: course.price.toString(),
  };
}

// ================================
// Create Course
// ================================

export async function createCourse(
  instructorId: string,
  input: CreateCourseInput,
  file?: Express.Multer.File,
) {
  let thumbnailUrl: string | null = null;

  try {
    if (file) {
      thumbnailUrl = await saveCourseThumbnail(file);
    }

    const course = await prisma.course.create({
      data: {
        instructorId,
        categoryId: input.categoryId,
        title: input.title,
        slug: generateCourseSlug(input.title),
        description: input.description,
        thumbnailUrl,
        duration: input.duration || null,
        price: new Prisma.Decimal(input.price),
        status: input.status ?? "DRAFT",
      },

      select: managedCourseSelect,
    });

    return {
      ...course,
      price: course.price.toString(),
    };
  } catch (error) {
    // Remove newly uploaded image if creation fails
    await cleanupImage(thumbnailUrl);

    handleCourseError(error);
  }
}

// ================================
// Update Owned Course
// ================================

export async function updateCourse(
  id: string,
  instructorId: string,
  input: UpdateCourseInput,
  file?: Express.Multer.File,
) {
  const data: Prisma.CourseUncheckedUpdateInput = {};

  let previousThumbnail: string | null = null;
  let newThumbnail: string | null = null;

  const changesThumbnail =
    Boolean(file) || input.removeThumbnail === true;

  if (file && input.removeThumbnail) {
    throw new ApiError(
      400,
      "Cannot upload and remove an image at the same time.",
    );
  }

  // Update course details
  if (input.title !== undefined) {
    data.title = input.title;
  }

  if (input.description !== undefined) {
    data.description = input.description;
  }

  if (input.categoryId !== undefined) {
    data.categoryId = input.categoryId;
  }

  if (input.duration !== undefined) {
    data.duration = input.duration || null;
  }

  if (input.price !== undefined) {
    data.price = new Prisma.Decimal(input.price);
  }

  if (input.status !== undefined) {
    data.status = input.status;
  }

  try {
    // Check ownership before saving a new image
    if (changesThumbnail) {
      const existingCourse = await prisma.course.findFirst({
        where: {
          id,
          instructorId,
        },

        select: {
          thumbnailUrl: true,
        },
      });

      if (!existingCourse) {
        throw new ApiError(
          404,
          "Course not found or not accessible",
        );
      }

      previousThumbnail = existingCourse.thumbnailUrl;
    }

    // Replace existing thumbnail
    if (file) {
      newThumbnail = await saveCourseThumbnail(file);

      data.thumbnailUrl = newThumbnail;
    }

    // Remove existing thumbnail
    if (input.removeThumbnail === true) {
      data.thumbnailUrl = null;
    }

    // Update database
    const course = await prisma.course.update({
      where: {
        id,
        instructorId,

        ...(changesThumbnail
          ? {
              thumbnailUrl: previousThumbnail,
            }
          : {}),
      },

      data,

      select: managedCourseSelect,
    });

    // Remove the previous image after successful update
    if (
      changesThumbnail &&
      previousThumbnail !== course.thumbnailUrl
    ) {
      await cleanupImage(previousThumbnail);
    }

    return {
      ...course,
      price: course.price.toString(),
    };
  } catch (error) {
    // Remove newly uploaded image if update fails
    await cleanupImage(newThumbnail);

    handleCourseError(error);
  }
}

// ================================
// Delete Owned Course
// ================================

export async function deleteCourse(
  id: string,
  instructorId: string,
) {
  try {
    const course = await prisma.course.delete({
      where: {
        id,
        instructorId,
      },

      select: {
        id: true,
        title: true,
        thumbnailUrl: true,
      },
    });

    // Delete image only after database deletion succeeds
    await cleanupImage(course.thumbnailUrl);

    return {
      id: course.id,
      title: course.title,
    };
  } catch (error) {
    handleCourseError(
      error,
      "Cannot delete a course that contains enrollments",
    );
  }
}