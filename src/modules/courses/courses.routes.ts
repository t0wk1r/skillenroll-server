import { Router } from "express";

import {
  requireAuth,
} from "../../middleware/auth.middleware.js";

import {
  requireAdmin,
  requireInstructor,
} from "../../middleware/role.middleware.js";

import {
  requireTrustedOrigin,
} from "../../middleware/csrf.middleware.js";

import {
  uploadCourseThumbnail,
} from "../../middleware/upload.middleware.js";

import {
  getCourses,
  getCourseDetails,
  getMyCourses,
  getMyCourse,
  getAdminCourses,
  addCourse,
  editCourse,
  removeCourse,
} from "./courses.controller.js";

const router = Router();

// Disable caching
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// ================================
// Public Routes
// ================================

router.get("/", getCourses);

router.get(
  "/details/:slug",
  getCourseDetails,
);

// ================================
// Admin Routes
// ================================

router.get(
  "/admin",
  requireAuth,
  requireAdmin,
  getAdminCourses,
);

// ================================
// Instructor Routes
// ================================

router.get(
  "/mine",
  requireAuth,
  requireInstructor,
  getMyCourses,
);

router.get(
  "/mine/:id",
  requireAuth,
  requireInstructor,
  getMyCourse,
);

// Create course
router.post(
  "/",
  requireAuth,
  requireInstructor,
  requireTrustedOrigin,
  uploadCourseThumbnail,
  addCourse,
);

// Update course
router.patch(
  "/:id",
  requireAuth,
  requireInstructor,
  requireTrustedOrigin,
  uploadCourseThumbnail,
  editCourse,
);

// Delete course
router.delete(
  "/:id",
  requireAuth,
  requireInstructor,
  requireTrustedOrigin,
  removeCourse,
);

export default router;