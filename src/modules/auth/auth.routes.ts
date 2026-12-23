import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import {
  requireAuth,
} from "../../middleware/auth.middleware.js";

import {
  requireTrustedOrigin,
} from "../../middleware/csrf.middleware.js";

import {
  register,
  login,
  me,
  logout,
} from "./auth.controller.js";

import {
  googleNonce,
  googleLogin,
} from "./google.controller.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: "Too many login attempts. Try again later.",
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many registration attempts.",
  },
});

const nonceLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many Google login requests.",
  },
});

// ================================
// Common middleware
// ================================

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.use(requireTrustedOrigin);

// ================================
// Email authentication
// ================================

router.post("/register", registerLimiter, register);

router.post("/login", loginLimiter, login);

// ================================
// Google authentication
// ================================

router.post("/google/nonce", nonceLimiter, googleNonce);

router.post("/google", loginLimiter, googleLogin);

// ================================
// Current user and logout
// ================================

router.get("/me", requireAuth, me);

router.post("/logout", logout);

export default router;