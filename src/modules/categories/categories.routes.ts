import { Router } from "express";

import {
  requireAuth,
} from "../../middleware/auth.middleware.js";

import {
  requireAdmin,
} from "../../middleware/role.middleware.js";

import {
  requireTrustedOrigin,
} from "../../middleware/csrf.middleware.js";

import {
  getCategories,
  getCategoryOptions,
  getCategory,
  addCategory,
  editCategory,
  removeCategory,
} from "./categories.controller.js";

const router = Router();

// Disable caching
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// Public category options
router.get("/options", getCategoryOptions);

// All remaining routes require Admin access
router.use(requireAuth, requireAdmin);

// List categories
router.get("/", getCategories);

// Single category
router.get("/:id", getCategory);

// Create
router.post(
  "/",
  requireTrustedOrigin,
  addCategory,
);

// Update
router.patch(
  "/:id",
  requireTrustedOrigin,
  editCategory,
);

// Delete
router.delete(
  "/:id",
  requireTrustedOrigin,
  removeCategory,
);

export default router;