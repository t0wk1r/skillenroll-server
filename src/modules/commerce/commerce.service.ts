import { randomBytes } from "node:crypto";
import { prisma } from "../../config/database.js";
import { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CheckoutInput,
  EnrollmentListInput,
  PaymentListInput,
} from "./commerce.validation.js";
import {
  gatewayConfig,
  initializeGateway,
  isGatewayUrl,
  queryGatewayPayment,
  validateGatewayPayment,
} from "./sslcommerz.js";
import { evaluateVerification } from "./commerce.policy.js";

const LIMIT = 10;

type Scope = { role: "ADMIN" } | { role: "INSTRUCTOR"; id: string } | { role: "STUDENT"; id: string };

async function serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          ["P2034", "P2002"].includes(error.code)) {
        if (attempt < 2) continue;
        throw new ApiError(409, "Concurrent request. Refresh and try again.");
      }
      throw error;
    }
  }
  throw new ApiError(409, "Concurrent request. Refresh and try again.");
}

const enrollmentSelect = {
  id: true, amount: true, currency: true, status: true,
  createdAt: true, paidAt: true, approvedAt: true, completedAt: true, cancelledAt: true,
  course: {
    select: {
      id: true, title: true, slug: true,
      instructor: { select: { id: true, name: true } },
    },
  },
  student: { select: { id: true, name: true, email: true } },
  payments: {
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 1,
    select: { id: true, status: true, transactionId: true },
  },
} as const satisfies Prisma.EnrollmentSelect;

function meta(page: number, total: number) {
  return { page, limit: LIMIT, total, totalPages: Math.ceil(total / LIMIT) };
}

export async function listEnrollments(input: EnrollmentListInput, scope: Scope) {
  const where: Prisma.EnrollmentWhereInput = {};
  if (scope.role === "INSTRUCTOR") where.course = { instructorId: scope.id };
  if (scope.role === "STUDENT") where.studentId = scope.id;
  if (input.status) where.status = input.status;
  if (input.search) {
    const contains = { contains: input.search, mode: "insensitive" as const };
    where.OR = [
      { course: { title: contains } },
      { student: { name: contains } },
      { student: { email: contains } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.enrollment.findMany({
      where, select: enrollmentSelect,
      orderBy: [{ createdAt: input.sort === "oldest" ? "asc" : "desc" }, { id: "asc" }],
      skip: (input.page - 1) * LIMIT, take: LIMIT,
    }),
    prisma.enrollment.count({ where }),
  ]);
  return {
    data: rows.map(row => ({
      ...row,
      amount: row.amount.toFixed(2),
      student: scope.role === "STUDENT" ? { id: row.student.id, name: row.student.name } : row.student,
    })),
    meta: meta(input.page, total),
  };
}

const paymentSelect = {
  id: true, status: true, transactionId: true, amount: true, currency: true,
  gateway: true, paymentMethod: true, verifiedAt: true, createdAt: true,
  failureReason: true, checkoutUrl: true,
  enrollment: {
    select: {
      id: true, status: true,
      student: { select: { id: true, name: true, email: true } },
      course: { select: { id: true, title: true, slug: true } },
    },
  },
} as const satisfies Prisma.PaymentSelect;

export async function listPayments(input: PaymentListInput, scope: Exclude<Scope, { role: "INSTRUCTOR" }>) {
  const where: Prisma.PaymentWhereInput = {};
  if (scope.role === "STUDENT") where.enrollment = { studentId: scope.id };
  if (input.status) where.status = input.status;
  if (input.search) {
    const contains = { contains: input.search, mode: "insensitive" as const };
    where.OR = [
      { transactionId: contains },
      { enrollment: { course: { title: contains } } },
      { enrollment: { student: { name: contains } } },
      { enrollment: { student: { email: contains } } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.payment.findMany({
      where, select: paymentSelect,
      orderBy: [{ createdAt: input.sort === "oldest" ? "asc" : "desc" }, { id: "asc" }],
      skip: (input.page - 1) * LIMIT, take: LIMIT,
    }),
    prisma.payment.count({ where }),
  ]);
  return {
    data: rows.map(({ checkoutUrl, ...row }) => ({
      ...row,
      amount: row.amount.toFixed(2),
      checkoutUrl: scope.role === "STUDENT" && row.status === "PENDING" &&
        checkoutUrl && isGatewayUrl(checkoutUrl) ? checkoutUrl : null,
      enrollment: {
        ...row.enrollment,
        student: scope.role === "STUDENT"
          ? { id: row.enrollment.student.id, name: row.enrollment.student.name }
          : row.enrollment.student,
      },
    })),
    meta: meta(input.page, total),
  };
}

export async function updateEnrollmentStatus(id: string, instructorId: string, status: "APPROVED" | "COMPLETED") {
  const expected = status === "APPROVED" ? "PAID" : "APPROVED";
  const result = await prisma.enrollment.updateMany({
    where: { id, course: { instructorId }, status: expected },
    data: status === "APPROVED" ? { status, approvedAt: new Date() } : { status, completedAt: new Date() },
  });
  if (result.count !== 1) {
    throw new ApiError(409, "Enrollment is not accessible or the status transition is not allowed.");
  }
}

export async function cancelEnrollment(id: string, studentId: string) {
  await serializable(async tx => {
    const enrollment = await tx.enrollment.findFirst({
      where: { id, studentId },
      include: { payments: { select: { status: true } } },
    });
    if (!enrollment) throw new ApiError(404, "Enrollment not found.");
    if (enrollment.status !== "PENDING" ||
        enrollment.payments.some(payment => ["PENDING", "REVIEW", "PAID"].includes(payment.status))) {
      throw new ApiError(409, "Cancel only an unpaid enrollment without an active payment. Check payment status first.");
    }
    await tx.enrollment.update({
      where: { id, studentId, status: "PENDING" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  });
}

export async function startCheckout(studentId: string, input: CheckoutInput) {
  // Ensure gateway configuration exists before creating a database record.
  gatewayConfig();
  const prepared = await serializable(async tx => {
    const student = await tx.user.findFirst({
      where: { id: studentId, role: "STUDENT", status: "ACTIVE" },
      select: { id: true, name: true, email: true },
    });
    if (!student) throw new ApiError(403, "Student access required.");
    if (student.email.length > 50) throw new ApiError(400, "Customer email is too long for this gateway.");

    const course = await tx.course.findFirst({
      where: {
        id: input.courseId, status: "PUBLISHED",
        instructor: { status: "ACTIVE", role: "INSTRUCTOR" },
      },
      select: { id: true, title: true, price: true },
    });
    if (!course) throw new ApiError(404, "Course is not available.");

    let enrollment = await tx.enrollment.findUnique({
      where: { studentId_courseId: { studentId, courseId: course.id } },
      include: { payments: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] } },
    });
    if (enrollment && !["PENDING", "CANCELLED"].includes(enrollment.status)) {
      throw new ApiError(409, "You are already enrolled in this course.");
    }
    if (enrollment?.payments.some(p => p.status === "PAID" || p.status === "REVIEW")) {
      throw new ApiError(409, "A payment exists for this course. Check payment history.");
    }

    const active = enrollment?.payments.find(p => p.status === "PENDING");
    if (active) {
      if (active.checkoutUrl && isGatewayUrl(active.checkoutUrl)) {
        if (!active.amount.equals(new Prisma.Decimal(input.expectedAmount))) {
          throw new ApiError(409, "A checkout exists at a different price. Use payment history to continue.");
        }
        return { existing: true as const, url: active.checkoutUrl };
      }
      throw new ApiError(409, "Payment initialization is pending. Check payment history before retrying.");
    }

    const amount = course.price;
    if (!amount.equals(new Prisma.Decimal(input.expectedAmount))) {
      throw new ApiError(409, "Course price changed. Reload the course before paying.");
    }
    if (amount.lt(10) || amount.gt(500000)) {
      throw new ApiError(400, "SSLCommerz supports BDT payments from 10 to 500,000.");
    }

    if (!enrollment) {
      enrollment = await tx.enrollment.create({
        data: { studentId, courseId: course.id, amount, currency: "BDT", status: "PENDING" },
        include: { payments: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] } },
      });
    } else {
      enrollment = await tx.enrollment.update({
        where: { id: enrollment.id, studentId },
        data: { status: "PENDING", amount, currency: "BDT", cancelledAt: null },
        include: { payments: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] } },
      });
    }

    const payment = await tx.payment.create({
      data: {
        enrollmentId: enrollment.id,
        transactionId: "SE" + randomBytes(14).toString("hex"),
        amount, currency: "BDT", gateway: "SSLCOMMERZ", status: "PENDING",
      },
      select: { id: true, transactionId: true, amount: true },
    });
    return { existing: false as const, payment, student, course };
  });

  if (prepared.existing) return { url: prepared.url };
  const { payment, student, course } = prepared;

  // External API is called only after the database transaction is committed.
  const result = await initializeGateway({
    transactionId: payment.transactionId,
    amount: payment.amount.toFixed(2),
    title: course.title,
    name: student.name,
    email: student.email,
    phone: input.phone,
    address: input.address,
    city: input.city,
    postcode: input.postcode,
  });
  if (result.rejected) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: { status: "FAILED", failureReason: "Gateway rejected initialization." },
    });
    throw new ApiError(502, "Gateway rejected checkout. Please try again.");
  }

  const updated = await prisma.payment.updateMany({
    where: { id: payment.id, status: "PENDING" },
    data: { checkoutUrl: result.url },
  });
  if (!updated.count) throw new ApiError(409, "Payment status changed. Check payment history.");
  return { url: result.url };
}

// Only the gateway's authenticated validation response can confirm a payment.
async function applyValidation(transactionId: string, validationId: string) {
  const actual = await validateGatewayPayment(validationId);
  return serializable(async tx => {
    const payment = await tx.payment.findUnique({
      where: { transactionId },
      include: { enrollment: true },
    });
    if (!payment) throw new ApiError(404, "Transaction not found.");
    const decision = evaluateVerification({
      transactionId, amount: payment.amount.toFixed(2), currency: payment.currency,
    }, actual, validationId);
    if (decision === "INVALID") throw new ApiError(400, "Payment verification failed.");
    if (payment.status === "PAID") return payment.status;

    const otherPaid = await tx.payment.findFirst({
      where: { enrollmentId: payment.enrollmentId, status: "PAID", id: { not: payment.id } },
      select: { id: true },
    });
    const enrollmentMismatch = payment.enrollment.status !== "PENDING" ||
      !payment.enrollment.amount.equals(payment.amount) ||
      payment.enrollment.currency !== payment.currency;
    if (decision === "REVIEW" || enrollmentMismatch || otherPaid) {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "REVIEW", checkoutUrl: null,
          failureReason: "Gateway risk, amount mismatch or conflicting enrollment/payment. Manual review required.",
        },
      });
      return "REVIEW" as const;
    }

    const now = new Date();
    // Both status changes commit atomically.
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "PAID", checkoutUrl: null, validationId,
        bankTransactionId: typeof actual.bank_tran_id === "string" ? actual.bank_tran_id : null,
        paymentMethod: typeof actual.card_type === "string" ? actual.card_type : null,
        verifiedAt: now, failureReason: null,
      },
    });
    await tx.enrollment.update({
      where: { id: payment.enrollmentId, status: "PENDING" },
      data: { status: "PAID", paidAt: now },
    });
    return "PAID" as const;
  });
}

export async function synchronizePayment(transactionId: string, validationId?: string) {
  const payment = await prisma.payment.findUnique({ where: { transactionId } });
  if (!payment) throw new ApiError(404, "Transaction not found.");
  if (payment.status === "PAID") return payment.status;

  if (validationId) return applyValidation(transactionId, validationId);

  const records = await queryGatewayPayment(transactionId);
  const successful = records.find(record =>
    ["VALID", "VALIDATED"].includes(String(record.status)) &&
    typeof record.val_id === "string" && record.val_id.length > 0 && record.val_id.length <= 50
  );
  if (successful && typeof successful.val_id === "string") {
    return applyValidation(transactionId, successful.val_id);
  }

  // No data or a non-final result cannot be treated as a failure.
  // Avoid retrying while a transaction may still settle.
  const terminal = records.length > 0 && records.every(record =>
    ["FAILED", "CANCELLED", "EXPIRED"].includes(String(record.status))
  );
  if (terminal) {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: records.every(r => ["CANCELLED", "EXPIRED"].includes(String(r.status))) ? "CANCELLED" : "FAILED",
        checkoutUrl: null,
        failureReason: "Gateway reported an unsuccessful or closed transaction.",
      },
    });
  }
  const current = await prisma.payment.findUniqueOrThrow({
    where: { id: payment.id }, select: { status: true },
  });
  return current.status;
}

export async function refreshPayment(id: string, studentId?: string) {
  const payment = await prisma.payment.findFirst({
    where: { id, ...(studentId ? { enrollment: { studentId } } : {}) },
    select: { transactionId: true },
  });
  if (!payment) throw new ApiError(404, "Payment not found.");
  return synchronizePayment(payment.transactionId);
}

// Current student's enrollment for a specific course.
export async function getMyCourseEnrollment(
  studentId: string,
  courseId: string,
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: {
      studentId_courseId: { studentId, courseId },
    },
    select: {
      id: true,
      status: true,
      payments: {
        where: {
          status: {
            in: ["PENDING", "PAID", "REVIEW"],
          },
        },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!enrollment) return null;

  return {
    id: enrollment.id,
    status: enrollment.status,
    hasBlockingPayment: enrollment.payments.length > 0,
  };
}
