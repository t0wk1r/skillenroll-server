import "dotenv/config";

import bcrypt from "bcryptjs";

import { prisma } from "../src/config/database.js";

import {
  UserRole,
  UserStatus,
} from "../src/generated/prisma/client.js";

async function main() {
  const name = process.env.ADMIN_NAME?.trim() || "Admin";

  const email = process.env.ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  const password = process.env.ADMIN_PASSWORD;

  // Validate email
  if (
    !email ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error("A valid ADMIN_EMAIL is required.");
  }

  // Validate name
  if (name.length < 2 || name.length > 150) {
    throw new Error("Invalid admin name.");
  }

  // Validate password
  if (!password || password.length < 8) {
    throw new Error(
      "ADMIN_PASSWORD must contain at least 8 characters.",
    );
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "ADMIN_PASSWORD must not exceed 72 bytes.",
    );
  }

  // Find existing account
  const existingAdmin = await prisma.user.findUnique({
    where: { email },
  });

  // Protect existing accounts
  if (
    existingAdmin &&
    (
      existingAdmin.role !== UserRole.ADMIN ||
      existingAdmin.googleSub
    )
  ) {
    throw new Error(
      "Account conflict. Please use a different admin email.",
    );
  }

  // Generate password hash
  const passwordHash = await bcrypt.hash(password, 12);

  if (existingAdmin) {
    // Update existing admin
    const result = await prisma.user.updateMany({
      where: {
        id: existingAdmin.id,
        role: UserRole.ADMIN,
        googleSub: null,
      },
      data: {
        name,
        passwordHash,
        tokenVersion: {
          increment: 1,
        },
      },
    });

    if (result.count !== 1) {
      throw new Error(
        "Admin account could not be updated.",
      );
    }

    console.log("Admin account updated successfully.");
  } else {
    // Create admin account
    await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });

    console.log("Admin account created successfully.");
  }

  console.log(`Admin email: ${email}`);
}

main()
  .catch((error: unknown) => {
    console.error(
      "Seed failed:",
      error instanceof Error ? error.message : error,
    );

    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });