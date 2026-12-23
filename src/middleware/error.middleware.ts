import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { ApiError } from "../utils/api-error.js";

export const errorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });

    return;
  }

  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });

    return;
  }

  if (error?.type === "entity.parse.failed") {
    res.status(400).json({
      success: false,
      message: "Invalid request body",
    });

    return;
  }

  if (error?.type === "entity.too.large") {
    res.status(413).json({
      success: false,
      message: "Request body is too large",
    });

    return;
  }

  console.error("Unhandled API error:", error?.name);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};