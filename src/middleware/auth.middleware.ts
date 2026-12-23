import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { prisma } from "../config/database.js";

import {
  AUTH_COOKIE_NAME,
  verifyAccessToken,
} from "../utils/jwt.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  // Read JWT cookie
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (typeof token !== "string" || !token) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });

    return;
  }

  let payload: ReturnType<typeof verifyAccessToken>;

  // Verify JWT
  try {
    payload = verifyAccessToken(token);
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });

    return;
  }

  try {
    // Find authenticated user
    const user = await prisma.user.findUnique({
      where: {
        id: payload.userId,
      },
      select: {
        id: true,
        role: true,
        status: true,
        tokenVersion: true,
      },
    });

    // Verify session
    if (
      !user ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      res.status(401).json({
        success: false,
        message: "Session is no longer valid",
      });

      return;
    }

    // Verify account status
    if (user.status !== "ACTIVE") {
      res.status(403).json({
        success: false,
        message: "Your account is blocked",
      });

      return;
    }

    // Attach authenticated user
    req.user = {
      id: user.id,
      role: user.role,
    };

    // Continue to the next middleware
    next();
  } catch (error) {
    next(error);
  }
}