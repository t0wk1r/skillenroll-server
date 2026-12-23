import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { UserRole } from "../generated/prisma/client.js";

export function requireRole(...allowedRoles: UserRole[]) {
  return (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    // Verify authenticated user
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });

      return;
    }

    // Verify role permission
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource",
      });

      return;
    }

    next();
  };
}

// Role-specific middleware
export const requireAdmin = requireRole(UserRole.ADMIN);

export const requireInstructor = requireRole(
  UserRole.INSTRUCTOR,
);

export const requireStudent = requireRole(
  UserRole.STUDENT,
);