import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { ApiError } from "../../utils/api-error.js";

import {
  categoryIdSchema,
  categoryListSchema,
  createCategorySchema,
  updateCategorySchema,
} from "./categories.validation.js";

import {
  listCategories,
  listCategoryOptions,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} from "./categories.service.js";

// Validate route parameter
function parseCategoryId(req: Request) {
  const parsed = categoryIdSchema.safeParse(
    req.params.id,
  );

  if (!parsed.success) {
    throw new ApiError(
      400,
      "Invalid category ID",
    );
  }

  return parsed.data;
}

// Get all categories
export async function getCategories(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = categoryListSchema.safeParse(
      req.query,
    );

    if (!parsed.success) {
      throw new ApiError(
        400,
        parsed.error.issues[0]?.message || "Invalid query",
      );
    }

    const result = await listCategories(parsed.data);

    res.status(200).json({
      success: true,
      data: result.categories,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// Get public category options
export async function getCategoryOptions(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const categories = await listCategoryOptions();

    res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
}

// Get category details
export async function getCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parseCategoryId(req);

    const category = await getCategoryById(id);

    res.status(200).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

// Create category
export async function addCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = createCategorySchema.safeParse(
      req.body,
    );

    if (!parsed.success) {
      throw new ApiError(
        400,
        parsed.error.issues[0]?.message ||
          "Invalid category data",
      );
    }

    const category = await createCategory(
      parsed.data,
    );

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

// Update category
export async function editCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parseCategoryId(req);

    const parsed = updateCategorySchema.safeParse(
      req.body,
    );

    if (!parsed.success) {
      throw new ApiError(
        400,
        parsed.error.issues[0]?.message ||
          "Invalid category data",
      );
    }

    const category = await updateCategory(
      id,
      parsed.data,
    );

    res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

// Delete category
export async function removeCategory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const id = parseCategoryId(req);

    await deleteCategory(id);

    res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    next(error);
  }
}