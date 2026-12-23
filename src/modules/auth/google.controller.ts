import { randomBytes } from "node:crypto";

import type {
  Request,
  Response,
  CookieOptions,
} from "express";

import { z } from "zod";

import { ApiError } from "../../utils/api-error.js";

import {
  AUTH_COOKIE_NAME,
  TOKEN_EXPIRY_SECONDS,
} from "../../utils/jwt.js";

import { loginWithGoogle } from "./google.service.js";

const GOOGLE_NONCE_COOKIE =
  "skillenroll_google_nonce";

const GOOGLE_NONCE_EXPIRY_MS =
  15 * 60 * 1000;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

const googleSchema = z
  .object({
    credential: z.string().min(1).max(10000),
  })
  .strict();

// Generate Google login challenge
export function googleNonce(
  _req: Request,
  res: Response,
) {
  if (!process.env.GOOGLE_CLIENT_ID?.trim()) {
    throw new ApiError(
      503,
      "Google login is not configured",
    );
  }

  const nonce = randomBytes(32)
    .toString("base64url");

  res.setHeader("Cache-Control", "no-store");

  res.cookie(GOOGLE_NONCE_COOKIE, nonce, {
    ...cookieOptions,
    maxAge: GOOGLE_NONCE_EXPIRY_MS,
  });

  res.status(200).json({
    success: true,
    data: { nonce },
  });
}

// Google registration and login
export async function googleLogin(
  req: Request,
  res: Response,
) {
  res.setHeader("Cache-Control", "no-store");

  const { credential } = googleSchema.parse(
    req.body,
  );

  const nonce =
    req.cookies?.[GOOGLE_NONCE_COOKIE];

  if (typeof nonce !== "string" || !nonce) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "[Google Auth] Challenge cookie missing or expired",
      );
    }

    throw new ApiError(
      401,
      "Google login challenge expired",
    );
  }

  // Clear the challenge cookie
  res.clearCookie(
    GOOGLE_NONCE_COOKIE,
    cookieOptions,
  );

  // Verify identity and create user if needed
  const result = await loginWithGoogle(
    credential,
    nonce,
  );

  // Create authenticated session
  res.cookie(AUTH_COOKIE_NAME, result.token, {
    ...cookieOptions,
    maxAge: TOKEN_EXPIRY_SECONDS * 1000,
  });

  res.status(200).json({
    success: true,
    message: "Google login successful",
    data: result.user,
  });
}