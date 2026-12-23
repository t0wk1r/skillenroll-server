import type {
  Request,
  Response,
  NextFunction,
} from "express";

import type { ZodType } from "zod";

import { ApiError } from "../../utils/api-error.js";

import {
  courseIdSchema,
  courseSlugSchema,
  publicCourseListSchema,
  managedCourseListSchema,
  createCourseSchema,
  updateCourseSchema,
} from "./courses.validation.js";

import {
  listCourses,
  getPublishedCourse,
  getOwnedCourse,
  createCourse,
  updateCourse,
  deleteCourse,
} from "./courses.service.js";

// ================================
// Validation Helper
// ================================

function validate<T>(
  schema: ZodType<T>,
  input: unknown,
): T {
  const parsed = schema.safeParse(input);

  if (!parsed.success) {
    throw new ApiError(
      400,
      parsed.error.issues[0]?.message || "Invalid input",
    );
  }

  return parsed.data;
}

// ================================
// Authenticated User
// ================================

function getUserId(req: Request) {
  if (!req.user) {
    throw new ApiError(
      401,
      "Authentication required",
    );
  }

  return req.user.id;
}

// ================================
// Public Course Listing
// ================================

export async function getCourses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = validate(
      publicCourseListSchema,
      req.query,
    );

    const result = await listCourses(
      input,
      { type: "public" },
    );

    res.status(200).json({
      success: true,
      data: result.courses,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Public Course Details
// ================================

export async function getCourseDetails(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const slug = validate(
      courseSlugSchema,
      req.params.slug,
    );

    const course = await getPublishedCourse(slug);

    res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Instructor Course Listing
// ================================

export async function getMyCourses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const instructorId = getUserId(req);

    const input = validate(
      managedCourseListSchema,
      req.query,
    );

    const result = await listCourses(input, {
      type: "instructor",
      instructorId,
    });

    res.status(200).json({
      success: true,
      data: result.courses,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Instructor Course Details
// ================================

export async function getMyCourse(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const instructorId = getUserId(req);

    const id = validate(
      courseIdSchema,
      req.params.id,
    );

    const course = await getOwnedCourse(
      id,
      instructorId,
    );

    res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Admin Course Listing
// ================================

export async function getAdminCourses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const input = validate(
      managedCourseListSchema,
      req.query,
    );

    const result = await listCourses(input, {
      type: "admin",
    });

    res.status(200).json({
      success: true,
      data: result.courses,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Create Course
// ================================

export async function addCourse(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const instructorId = getUserId(req);

    const input = validate(
      createCourseSchema,
      req.body,
    );

    const course = await createCourse(
      instructorId,
      input,
      req.file,
    );

    res.status(201).json({
      success: true,
      message: "Course created successfully",
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Update Course
// ================================

export async function editCourse(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const instructorId = getUserId(req);

    const id = validate(
      courseIdSchema,
      req.params.id,
    );

    const input = validate(
      updateCourseSchema,
      req.body,
    );

    const hasCourseFields = Object.keys(input).some(
      (key) => key !== "removeThumbnail",
    );

    if (
      !hasCourseFields &&
      !req.file &&
      !input.removeThumbnail
    ) {
      throw new ApiError(
        400,
        "At least one field is required.",
      );
    }

    if (req.file && input.removeThumbnail) {
      throw new ApiError(
        400,
        "Cannot upload and remove an image at the same time.",
      );
    }

    const course = await updateCourse(
      id,
      instructorId,
      input,
      req.file,
    );

    res.status(200).json({
      success: true,
      message: "Course updated successfully",
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

// ================================
// Delete Course
// ================================

export async function removeCourse(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const instructorId = getUserId(req);

    const id = validate(
      courseIdSchema,
      req.params.id,
    );

    await deleteCourse(
      id,
      instructorId,
    );

    res.status(200).json({
      success: true,
      message: "Course deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}