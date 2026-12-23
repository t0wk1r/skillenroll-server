import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

import { prisma } from "../../config/database.js";

import {
  Prisma,
  UserRole,
} from "../../generated/prisma/client.js";

import { ApiError } from "../../utils/api-error.js";
import { signAccessToken } from "../../utils/jwt.js";

import type {
  RegisterInput,
  LoginInput,
} from "./auth.validation.js";

// ================================
// Public user fields
// ================================

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  avatarUrl: true,
  createdAt: true,
} as const;

// Dummy hash for invalid login attempts
const dummyPasswordHash = bcrypt.hashSync(
  randomBytes(32).toString("hex"),
  12,
);

// ================================
// Register
// ================================

export async function registerUser(
  input: RegisterInput,
) {
  const email = input.email.trim().toLowerCase();

  const adminEmail = process.env.ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  // Protect reserved admin email
  if (email === adminEmail) {
    throw new ApiError(
      409,
      "Unable to register with this email",
    );
  }

  const passwordHash = await bcrypt.hash(
    input.password,
    12,
  );

  try {
    return await prisma.user.create({
      data: {
        name: input.name,
        email,
        passwordHash,
        role: UserRole.STUDENT,
      },

      select: publicUserSelect,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ApiError(
        409,
        "Unable to register with this email",
      );
    }

    throw error;
  }
}

// ================================
// Login
// ================================

export async function loginUser(
  input: LoginInput,
) {
  const email = input.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email,
    },

    select: {
      ...publicUserSelect,
      passwordHash: true,
      tokenVersion: true,
    },
  });

  // Compare password
  const validPassword = await bcrypt.compare(
    input.password,
    user?.passwordHash || dummyPasswordHash,
  );

  // Verify credentials
  if (
    !user ||
    !user.passwordHash ||
    !validPassword
  ) {
    throw new ApiError(
      401,
      "Invalid email or password",
    );
  }

  // Verify account status
  if (user.status !== "ACTIVE") {
    throw new ApiError(
      403,
      "Your account is blocked",
    );
  }

  // Generate JWT
  const token = signAccessToken(
    user.id,
    user.tokenVersion,
  );

  // Remove sensitive fields
  const {
    passwordHash,
    tokenVersion,
    ...profile
  } = user;

  return {
    token,
    user: profile,
  };
}

// ================================
// Current user
// ================================

export async function getCurrentUser(
  userId: string,
) {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },

    select: publicUserSelect,
  });

  if (!user) {
    throw new ApiError(
      401,
      "User not found",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new ApiError(
      403,
      "Your account is blocked",
    );
  }

  return user;
}