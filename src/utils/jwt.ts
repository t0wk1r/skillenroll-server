import "dotenv/config";
import jwt from "jsonwebtoken";

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 64) {
  throw new Error("A strong JWT_SECRET is required");
}

const jwtSecret: string = secret;

export const AUTH_COOKIE_NAME = "skillenroll_token";

export const TOKEN_EXPIRY_SECONDS = 60 * 60;

const issuer = "skillenroll-api";
const audience = "skillenroll-client";

interface AccessTokenPayload {
  userId: string;
  tokenVersion: number;
}

export function signAccessToken(
  userId: string,
  tokenVersion: number,
): string {
  return jwt.sign(
    {
      ver: tokenVersion,
    },
    jwtSecret,
    {
      subject: userId,
      algorithm: "HS256",
      issuer,
      audience,
      expiresIn: TOKEN_EXPIRY_SECONDS,
    },
  );
}

export function verifyAccessToken(
  token: string,
): AccessTokenPayload {
  const payload = jwt.verify(token, jwtSecret, {
    algorithms: ["HS256"],
    issuer,
    audience,
  });

  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    typeof payload.ver !== "number" ||
    !Number.isInteger(payload.ver) ||
    payload.ver < 0
  ) {
    throw new Error("Invalid token payload");
  }

  return {
    userId: payload.sub,
    tokenVersion: payload.ver,
  };
}