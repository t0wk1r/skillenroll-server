import { prisma } from "../../config/database.js";

import { UserRole } from "../../generated/prisma/client.js";

import { ApiError } from "../../utils/api-error.js";

// Admin dashboard
async function getAdminOverview() {
  const [users, courses, enrollments, payments] =
    await Promise.all([
      prisma.user.count(),

      prisma.course.count(),

      prisma.enrollment.count(),

      prisma.payment.aggregate({
        where: {
          status: "PAID",
          currency: "BDT",
        },
        _sum: {
          amount: true,
        },
      }),
    ]);

  return {
    totalUsers: users,
    totalCourses: courses,
    totalEnrollments: enrollments,
    totalRevenue: payments._sum.amount?.toString() ?? "0",
  };
}

// Instructor dashboard
async function getInstructorOverview(instructorId: string) {
  const [
    totalCourses,
    publishedCourses,
    totalEnrollments,
    completedEnrollments,
  ] = await Promise.all([
    prisma.course.count({
      where: {
        instructorId,
      },
    }),

    prisma.course.count({
      where: {
        instructorId,
        status: "PUBLISHED",
      },
    }),

    prisma.enrollment.count({
      where: {
        course: {
          instructorId,
        },
      },
    }),

    prisma.enrollment.count({
      where: {
        status: "COMPLETED",
        course: {
          instructorId,
        },
      },
    }),
  ]);

  return {
    totalCourses,
    publishedCourses,
    totalEnrollments,
    completedEnrollments,
  };
}

// Student dashboard
async function getStudentOverview(studentId: string) {
  const [
    totalEnrollments,
    activeEnrollments,
    completedEnrollments,
    payments,
  ] = await Promise.all([
    prisma.enrollment.count({
      where: {
        studentId,
      },
    }),

    prisma.enrollment.count({
      where: {
        studentId,
        status: {
          in: ["PAID", "APPROVED"],
        },
      },
    }),

    prisma.enrollment.count({
      where: {
        studentId,
        status: "COMPLETED",
      },
    }),

    prisma.payment.aggregate({
      where: {
        status: "PAID",
        currency: "BDT",
        enrollment: {
          studentId,
        },
      },
      _sum: {
        amount: true,
      },
    }),
  ]);

  return {
    totalEnrollments,
    activeEnrollments,
    completedEnrollments,
    totalSpent: payments._sum.amount?.toString() ?? "0",
  };
}

// Role-based dashboard overview
export async function getDashboardOverview(
  userId: string,
  role: UserRole,
) {
  switch (role) {
    case UserRole.ADMIN:
      return {
        role,
        stats: await getAdminOverview(),
      };

    case UserRole.INSTRUCTOR:
      return {
        role,
        stats: await getInstructorOverview(userId),
      };

    case UserRole.STUDENT:
      return {
        role,
        stats: await getStudentOverview(userId),
      };

    default:
      throw new ApiError(403, "Access denied");
  }
}