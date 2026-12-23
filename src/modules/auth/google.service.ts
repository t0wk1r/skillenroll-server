import { OAuth2Client } from "google-auth-library";

import { prisma } from "../../config/database.js";

import {
  Prisma,
  UserRole,
} from "../../generated/prisma/client.js";

import { ApiError } from "../../utils/api-error.js";
import { signAccessToken } from "../../utils/jwt.js";

const googleClient = new OAuth2Client();

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  avatarUrl: true,
  tokenVersion: true,
  createdAt: true,
} as const;

export async function loginWithGoogle(
  credential: string,
  expectedNonce: string,
) {
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    throw new ApiError(
      503,
      "Google login is not configured",
    );
  }

  const ticket = await googleClient
    .verifyIdToken({
      idToken: credential,
      audience: clientId,
    })
    .catch(() => {
      throw new ApiError(401, "Invalid Google credential");
    });

  const payload = ticket.getPayload();

  const nonce = (
    payload as { nonce?: unknown } | undefined
  )?.nonce;

  if (
    !payload ||
    !payload.sub ||
    nonce !== expectedNonce ||
    !payload.email ||
    payload.email_verified !== true
  ) {
    throw new ApiError(
      401,
      "Google identity verification failed",
    );
  }

  const email = payload.email.trim().toLowerCase();

  if (email.length > 255) {
    throw new ApiError(400, "Invalid email address");
  }

  const trustedEmail =
    email.endsWith("@gmail.com") || Boolean(payload.hd);

  if (!trustedEmail) {
    throw new ApiError(
      400,
      "Please use Gmail or a Google Workspace account",
    );
  }

  let user = await prisma.user.findUnique({
    where: {
      googleSub: payload.sub,
    },
    select: userSelect,
  });

  if (!user) {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ApiError(
        409,
        "An account already exists. Please use your existing login method.",
      );
    }

    try {
      user = await prisma.user.create({
        data: {
          name: (
            payload.name ||
            payload.given_name ||
            "Google User"
          ).slice(0, 150),
          email,
          googleSub: payload.sub,
          avatarUrl: payload.picture || null,
          role: UserRole.STUDENT,
        },
        select: userSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ApiError(
          409,
          "Account already exists. Please try again.",
        );
      }

      throw error;
    }
  }

  if (user.status !== "ACTIVE") {
    throw new ApiError(403, "Your account is blocked");
  }

  const token = signAccessToken(
    user.id,
    user.tokenVersion,
  );

  const { tokenVersion, ...profile } = user;

  return {
    token,
    user: profile,
  };
}