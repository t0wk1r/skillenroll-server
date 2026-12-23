import { prisma } from "../../config/database.js";

import {
  Prisma,
  UserRole,
} from "../../generated/prisma/client.js";

import { ApiError } from "../../utils/api-error.js";

import type {
  UserListInput,
  UpdateRoleInput,
  UpdateStatusInput,
} from "./users.validation.js";

const PAGE_SIZE = 10;

// Safe user fields
const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ================================
// User listing
// ================================

export async function listUsers(input: UserListInput) {
  const where: Prisma.UserWhereInput = {};

  // Search
  if (input.search) {
    where.OR = [
      {
        name: {
          contains: input.search,
          mode: "insensitive",
        },
      },
      {
        email: {
          contains: input.search,
          mode: "insensitive",
        },
      },
    ];
  }

  // Role filter
  if (input.role) {
    where.role = input.role;
  }

  // Status filter
  if (input.status) {
    where.status = input.status;
  }

  // Sorting
  const sorting: Record<
    UserListInput["sort"],
    Prisma.UserOrderByWithRelationInput
  > = {
    newest: { createdAt: "desc" },
    oldest: { createdAt: "asc" },
    name_asc: { name: "asc" },
    name_desc: { name: "desc" },
  };

  const skip = (input.page - 1) * PAGE_SIZE;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: [
        sorting[input.sort],
        { id: "asc" },
      ],
      skip,
      take: PAGE_SIZE,
    }),

    prisma.user.count({
      where,
    }),
  ]);

  return {
    users,
    meta: {
      page: input.page,
      limit: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    },
  };
}

// ================================
// Verify manageable account
// ================================

async function getManageableUser(
  userId: string,
  actorId: string,
) {
  if (userId === actorId) {
    throw new ApiError(
      403,
      "You cannot modify your own account",
    );
  }

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: userSelect,
  });

  if (!user) {
    throw new ApiError(
      404,
      "User not found",
    );
  }

  if (user.role === UserRole.ADMIN) {
    throw new ApiError(
      403,
      "Administrator accounts are protected",
    );
  }

  return user;
}

// ================================
// Change user role
// ================================

export async function updateUserRole(
  userId: string,
  actorId: string,
  input: UpdateRoleInput,
) {
  const user = await getManageableUser(
    userId,
    actorId,
  );

  if (user.role === input.role) {
    return user;
  }

  // Protect existing course ownership
  if (user.role === UserRole.INSTRUCTOR) {
    const courses = await prisma.course.count({
      where: {
        instructorId: userId,
      },
    });

    if (courses > 0) {
      throw new ApiError(
        409,
        "Cannot change role while the instructor owns courses",
      );
    }
  }

  // Protect existing student enrollment history
  if (user.role === UserRole.STUDENT) {
    const enrollments = await prisma.enrollment.count({
      where: {
        studentId: userId,
      },
    });

    if (enrollments > 0) {
      throw new ApiError(
        409,
        "Cannot change role while the student has enrollments",
      );
    }
  }

  const result = await prisma.user.updateMany({
    where: {
      id: userId,
      role: user.role,
    },
    data: {
      role: input.role,
      tokenVersion: {
        increment: 1,
      },
    },
  });

  if (result.count !== 1) {
    throw new ApiError(
      409,
      "Account has changed. Please try again.",
    );
  }

  return prisma.user.findUniqueOrThrow({
    where: {
      id: userId,
    },
    select: userSelect,
  });
}

// ================================
// Block / Unblock user
// ================================

export async function updateUserStatus(
  userId: string,
  actorId: string,
  input: UpdateStatusInput,
) {
  const user = await getManageableUser(
    userId,
    actorId,
  );

  if (user.status === input.status) {
    return user;
  }

  const result = await prisma.user.updateMany({
    where: {
      id: userId,
      role: user.role,
      status: user.status,
    },
    data: {
      status: input.status,
      tokenVersion: {
        increment: 1,
      },
    },
  });

  if (result.count !== 1) {
    throw new ApiError(
      409,
      "Account has changed. Please try again.",
    );
  }

  return prisma.user.findUniqueOrThrow({
    where: {
      id: userId,
    },
    select: userSelect,
  });
}