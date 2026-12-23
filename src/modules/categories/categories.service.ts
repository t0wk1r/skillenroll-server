import { prisma } from "../../config/database.js";

import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../utils/api-error.js";

import type {
  CategoryListInput,
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./categories.validation.js";

const PAGE_SIZE = 10;

const categorySelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      courses: true,
    },
  },
} as const;

// Generate URL-friendly slug
function generateSlug(name: string) {
  const slug = name
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

  if (!slug || slug.length > 150) {
    throw new ApiError(
      400,
      "Unable to generate a valid category slug",
    );
  }

  return slug;
}

// Handle database errors
function handleCategoryError(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError
  ) {
    if (error.code === "P2002") {
      throw new ApiError(
        409,
        "A category with this name already exists",
      );
    }

    if (error.code === "P2003") {
      throw new ApiError(
        409,
        "Cannot delete a category that contains courses",
      );
    }

    if (error.code === "P2025") {
      throw new ApiError(
        404,
        "Category not found",
      );
    }
  }

  throw error;
}

// ================================
// List categories
// ================================

export async function listCategories(
  input: CategoryListInput,
) {
  const where: Prisma.CategoryWhereInput = {};

  if (input.search) {
    where.OR = [
      {
        name: {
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

  const sorting: Record<
    CategoryListInput["sort"],
    Prisma.CategoryOrderByWithRelationInput
  > = {
    newest: { createdAt: "desc" },
    oldest: { createdAt: "asc" },
    name_asc: { name: "asc" },
    name_desc: { name: "desc" },
  };

  const [categories, total] = await Promise.all([
    prisma.category.findMany({
      where,
      select: categorySelect,
      orderBy: [
        sorting[input.sort],
        { id: "asc" },
      ],
      skip: (input.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),

    prisma.category.count({
      where,
    }),
  ]);

  return {
    categories,

    meta: {
      page: input.page,
      limit: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    },
  };
}

// ================================
// Public category options
// ================================

export async function listCategoryOptions() {
  return prisma.category.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
    },
    orderBy: {
      name: "asc",
    },
  });
}

// ================================
// Get single category
// ================================

export async function getCategoryById(id: string) {
  const category = await prisma.category.findUnique({
    where: { id },
    select: categorySelect,
  });

  if (!category) {
    throw new ApiError(
      404,
      "Category not found",
    );
  }

  return category;
}

// ================================
// Create category
// ================================

export async function createCategory(
  input: CreateCategoryInput,
) {
  try {
    return await prisma.category.create({
      data: {
        name: input.name,
        slug: generateSlug(input.name),
        description: input.description || null,
      },
      select: categorySelect,
    });
  } catch (error) {
    handleCategoryError(error);
  }
}

// ================================
// Update category
// ================================

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
) {
  const data: Prisma.CategoryUpdateInput = {};

  if (input.name !== undefined) {
    data.name = input.name;
    data.slug = generateSlug(input.name);
  }

  if (input.description !== undefined) {
    data.description = input.description || null;
  }

  try {
    return await prisma.category.update({
      where: { id },
      data,
      select: categorySelect,
    });
  } catch (error) {
    handleCategoryError(error);
  }
}

// ================================
// Delete category
// ================================

export async function deleteCategory(id: string) {
  try {
    return await prisma.category.delete({
      where: { id },
      select: {
        id: true,
        name: true,
      },
    });
  } catch (error) {
    handleCategoryError(error);
  }
}