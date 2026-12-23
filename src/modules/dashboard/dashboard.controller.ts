import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { ApiError } from "../../utils/api-error.js";

import {
  getDashboardOverview,
} from "./dashboard.service.js";

export async function getOverview(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const overview = await getDashboardOverview(
      req.user.id,
      req.user.role,
    );

    res.status(200).json({
      success: true,
      data: overview,
    });
  } catch (error) {
    next(error);
  }
}