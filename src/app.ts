import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

// Configuration
import { prisma } from "./config/database.js";

import {
  COURSE_UPLOAD_DIR,
  COURSE_IMAGE_PATH,
} from "./config/storage.js";

// Module Routes
import authRoutes from "./modules/auth/auth.routes.js";
import dashboardRoutes from "./modules/dashboard/dashboard.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import categoriesRoutes from "./modules/categories/categories.routes.js";
import coursesRoutes from "./modules/courses/courses.routes.js";
import commerceRoutes from "./modules/commerce/commerce.routes.js";

// Middleware
import { errorHandler } from "./middleware/error.middleware.js";

const app = express();

// ================================
// Security Middleware
// ================================

app.disable("x-powered-by");

app.use(helmet());

// ================================
// CORS Configuration
// ================================

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// ================================
// Request Parsers
// ================================

app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: false,
    limit: "1mb",
  }),
);

app.use(cookieParser());

// ================================
// Static File Storage
// ================================

app.use(
  COURSE_IMAGE_PATH,
  express.static(COURSE_UPLOAD_DIR, {
    index: false,
    dotfiles: "deny",
    redirect: false,
    maxAge: "1d",
  }),
);

// ================================
// Public Routes
// ================================

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to SkillEnroll API",
  });
});

// ================================
// Database Health Check
// ================================

app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      status: "healthy",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      status: "unhealthy",
      database: "unavailable",
    });
  }
});

// ================================
// API Module Routes
// ================================

app.use("/api/auth", authRoutes);

app.use("/api/dashboard", dashboardRoutes);

app.use("/api/admin/users", usersRoutes);

app.use("/api/categories", categoriesRoutes);

app.use("/api/courses", coursesRoutes);

// Enrollment and Payment Routes
app.use("/api", commerceRoutes);

// ================================
// Not Found Handler
// ================================

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// ================================
// Global Error Handler
// ================================

app.use(errorHandler);

export default app;