import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { ApiError } from "../../utils/api-error.js";

import {
  userIdSchema,
  userListSchema,
  updateRoleSchema,
  updateStatusSchema,
} from "./users.validation.js";

import {
  listUsers,
  updateUserRole,
  updateUserStatus,
} from "./users.service.js";

// Get users
export async function getUsers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = userListSchema.safeParse(req.query);

    if (!parsed.success) {
      throw new ApiError(
        400,
        parsed.error.issues[0]?.message || "Invalid query",
      );
    }

    const result = await listUsers(parsed.data);

    res.status(200).json({
      success: true,
      data: result.users,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// Change role
export async function changeRole(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const id = userIdSchema.safeParse(req.params.id);
    const body = updateRoleSchema.safeParse(req.body);

    if (!id.success) {
      throw new ApiError(400, "Invalid user ID");
    }

    if (!body.success) {
      throw new ApiError(
        400,
        body.error.issues[0]?.message || "Invalid role",
      );
    }

    const user = await updateUserRole(
      id.data,
      req.user.id,
      body.data,
    );

    res.status(200).json({
      success: true,
      message: "User role updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

// Change status
export async function changeStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const id = userIdSchema.safeParse(req.params.id);
    const body = updateStatusSchema.safeParse(req.body);

    if (!id.success) {
      throw new ApiError(400, "Invalid user ID");
    }

    if (!body.success) {
      throw new ApiError(
        400,
        body.error.issues[0]?.message || "Invalid status",
      );
    }

    const user = await updateUserStatus(
      id.data,
      req.user.id,
      body.data,
    );

    res.status(200).json({
      success: true,
      message:
        user.status === "BLOCKED"
          ? "User blocked successfully"
          : "User unblocked successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}