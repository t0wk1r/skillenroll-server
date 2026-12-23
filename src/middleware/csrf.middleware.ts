import type { RequestHandler } from "express";

export const requireTrustedOrigin: RequestHandler = (
  req,
  res,
  next,
) => {
  const safeMethods = ["GET", "HEAD", "OPTIONS"];

  if (safeMethods.includes(req.method)) {
    next();
    return;
  }

  const allowedOrigin = new URL(
    process.env.CLIENT_URL || "http://localhost:3000",
  ).origin;

  const requestOrigin = req.get("origin");

  if (requestOrigin !== allowedOrigin) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin",
    });

    return;
  }

  next();
};