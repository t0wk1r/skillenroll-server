import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import type { ZodType } from "zod";
import { ApiError } from "../../utils/api-error.js";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { requireAdmin, requireInstructor, requireStudent } from "../../middleware/role.middleware.js";
import { requireTrustedOrigin } from "../../middleware/csrf.middleware.js";
import {
  idSchema, checkoutSchema, enrollmentListSchema, paymentListSchema,
  changeStatusSchema, transactionIdSchema, validationIdSchema,
} from "./commerce.validation.js";
import {
  listEnrollments, listPayments, updateEnrollmentStatus, cancelEnrollment,
  startCheckout, refreshPayment, synchronizePayment, getMyCourseEnrollment,
} from "./commerce.service.js";
import { clientOrigin } from "./sslcommerz.js";

const router = Router();
const limit = rateLimit({
  windowMs: 60_000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false,
  message: { success: false, message: "Too many payment requests. Try again later." },
});
const callbackLimit = rateLimit({
  windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false,
  message: { success: false, message: "Too many callback requests." },
});

function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(400, result.error.issues[0]?.message || "Invalid input");
  return result.data;
}

function userId(req: Request) {
  if (!req.user) throw new ApiError(401, "Authentication required");
  return req.user.id;
}

function run(handler: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    void handler(req, res).catch(next);
  };
}

// Admin can read everything; Instructor and Student can only see their own scope.
router.get("/enrollments/admin", requireAuth, requireAdmin, run(async (req, res) => {
  const result = await listEnrollments(parse(enrollmentListSchema, req.query), { role: "ADMIN" });
  res.json({ success: true, ...result });
}));

router.get("/enrollments/instructor", requireAuth, requireInstructor, run(async (req, res) => {
  const result = await listEnrollments(parse(enrollmentListSchema, req.query), {
    role: "INSTRUCTOR", id: userId(req),
  });
  res.json({ success: true, ...result });
}));

router.get("/enrollments/mine", requireAuth, requireStudent, run(async (req, res) => {
  const result = await listEnrollments(parse(enrollmentListSchema, req.query), {
    role: "STUDENT", id: userId(req),
  });
  res.json({ success: true, ...result });
}));

// Read only the authenticated student's enrollment for this course.
router.get("/enrollments/mine/course/:courseId", requireAuth, requireStudent, run(async (req, res) => {
  const courseId = parse(idSchema, req.params.courseId);
  const enrollment = await getMyCourseEnrollment(userId(req), courseId);
  res.status(200).json({ success: true, data: enrollment });
}));

router.patch("/enrollments/:id/status", requireAuth, requireInstructor, requireTrustedOrigin, run(async (req, res) => {
  const { status } = parse(changeStatusSchema, req.body);
  await updateEnrollmentStatus(parse(idSchema, req.params.id), userId(req), status);
  res.json({ success: true, message: "Enrollment status updated." });
}));

router.post("/enrollments/:id/cancel", requireAuth, requireStudent, requireTrustedOrigin, run(async (req, res) => {
  await cancelEnrollment(parse(idSchema, req.params.id), userId(req));
  res.json({ success: true, message: "Enrollment cancelled." });
}));

router.get("/payments/admin", requireAuth, requireAdmin, run(async (req, res) => {
  const result = await listPayments(parse(paymentListSchema, req.query), { role: "ADMIN" });
  res.json({ success: true, ...result });
}));

router.get("/payments/mine", requireAuth, requireStudent, run(async (req, res) => {
  const result = await listPayments(parse(paymentListSchema, req.query), {
    role: "STUDENT", id: userId(req),
  });
  res.json({ success: true, ...result });
}));

router.post("/payments/checkout", requireAuth, requireStudent, requireTrustedOrigin, limit, run(async (req, res) => {
  const result = await startCheckout(userId(req), parse(checkoutSchema, req.body));
  res.status(200).json({ success: true, data: result });
}));

router.post("/payments/admin/:id/refresh", requireAuth, requireAdmin, requireTrustedOrigin, limit, run(async (req, res) => {
  const status = await refreshPayment(parse(idSchema, req.params.id));
  res.json({ success: true, message: `Payment status: ${status}`, data: { status } });
}));

router.post("/payments/mine/:id/refresh", requireAuth, requireStudent, requireTrustedOrigin, limit, run(async (req, res) => {
  const status = await refreshPayment(parse(idSchema, req.params.id), userId(req));
  res.json({ success: true, message: `Payment status: ${status}`, data: { status } });
}));

// Gateway-initiated POSTs do not have the user's cookie or Origin.
// They may trigger a lookup only; no status is accepted from the request.
function callbackInput(req: Request) {
  const transactionId = parse(transactionIdSchema, req.body?.tran_id);
  const validationId = req.body?.val_id
    ? parse(validationIdSchema, req.body.val_id)
    : undefined;
  return { transactionId, validationId };
}

router.post("/payments/sslcommerz/ipn", callbackLimit, run(async (req, res) => {
  const { transactionId, validationId } = callbackInput(req);
  await synchronizePayment(transactionId, validationId);
  res.status(200).json({ success: true });
}));

for (const outcome of ["success", "fail", "cancel"] as const) {
  router.post(`/payments/sslcommerz/${outcome}`, callbackLimit, run(async (req, res) => {
    const redirect = new URL("/student/payments", clientOrigin());
    try {
      const { transactionId, validationId } = callbackInput(req);
      await synchronizePayment(transactionId, validationId);
      redirect.searchParams.set("result", "returned");
    } catch {
      // Browser returns even if gateway lookup fails. The history screen reads DB state.
      redirect.searchParams.set("result", "verification_pending");
    }
    res.redirect(303, redirect.toString());
  }));
}

export default router;
