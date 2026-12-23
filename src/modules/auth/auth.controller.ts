import type {
  Request,
  Response,
  CookieOptions,
} from "express";

import { prisma } from "../../config/database.js";

import {
  AUTH_COOKIE_NAME,
  TOKEN_EXPIRY_SECONDS,
  verifyAccessToken,
} from "../../utils/jwt.js";

import {
  registerSchema,
  loginSchema,
} from "./auth.validation.js";

import {
  registerUser,
  loginUser,
  getCurrentUser,
} from "./auth.service.js";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

// Register
export async function register(
  req: Request,
  res: Response,
) {
  const input = registerSchema.parse(req.body);

  const user = await registerUser(input);

  res.status(201).json({
    success: true,
    message: "Registration successful",
    data: user,
  });
}

// Login
export async function login(
  req: Request,
  res: Response,
) {
  const input = loginSchema.parse(req.body);

  const result = await loginUser(input);

  res.cookie(AUTH_COOKIE_NAME, result.token, {
    ...cookieOptions,
    maxAge: TOKEN_EXPIRY_SECONDS * 1000,
  });

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: result.user,
  });
}

// Current user
export async function me(
  req: Request,
  res: Response,
) {
  const user = await getCurrentUser(req.user!.id);

  res.status(200).json({
    success: true,
    data: user,
  });
}

// Logout
export async function logout(
  req: Request,
  res: Response,
) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);

  let payload: ReturnType<typeof verifyAccessToken> | null =
    null;

  if (typeof token === "string") {
    try {
      payload = verifyAccessToken(token);
    } catch {
      // Invalid or expired token: cookie is already cleared.
    }
  }

  if (payload) {
    await prisma.user.updateMany({
      where: {
        id: payload.userId,
        tokenVersion: payload.tokenVersion,
      },
      data: {
        tokenVersion: {
          increment: 1,
        },
      },
    });
  }

  res.status(200).json({
    success: true,
    message: "Logout successful",
  });
}