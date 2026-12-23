import { z } from "zod";

export const idSchema = z.string().uuid("Invalid ID");

const listing = z.object({
  search: z.string().trim().max(200).default(""),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  sort: z.enum(["newest", "oldest"]).default("newest"),
}).strict();

export const enrollmentListSchema = listing.extend({
  status: z.enum(["PENDING", "PAID", "APPROVED", "COMPLETED", "CANCELLED"]).optional(),
});

export const paymentListSchema = listing.extend({
  status: z.enum(["PENDING", "PAID", "FAILED", "CANCELLED", "REVIEW"]).optional(),
});

export const checkoutSchema = z.object({
  courseId: idSchema,
  expectedAmount: z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/),
  phone: z.string().trim().regex(/^\+?[0-9]{7,15}$/, "Enter a valid phone number"),
  address: z.string().trim().min(3).max(50),
  city: z.string().trim().min(2).max(50),
  postcode: z.string().trim().min(2).max(10),
}).strict();

export const changeStatusSchema = z.object({
  status: z.enum(["APPROVED", "COMPLETED"]),
}).strict();

export const transactionIdSchema = z.string().regex(/^SE[0-9a-f]{28}$/);
export const validationIdSchema = z.string().trim().min(1).max(50);

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type EnrollmentListInput = z.infer<typeof enrollmentListSchema>;
export type PaymentListInput = z.infer<typeof paymentListSchema>;
