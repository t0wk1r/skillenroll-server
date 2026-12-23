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
  getUsers,
  changeRole,
  changeStatus,
} from "./users.controller.js";

const router = Router();

// All routes require Admin authentication
router.use(requireAuth, requireAdmin);

// Disable caching
router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// User listing
router.get("/", getUsers);

// Change role
router.patch(
  "/:id/role",
  requireTrustedOrigin,
  changeRole,
);

// Block / Unblock
router.patch(
  "/:id/status",
  requireTrustedOrigin,
  changeStatus,
);

export default router;