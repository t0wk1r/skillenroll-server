import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

import { prisma } from "../src/config/database.ts";

const BASE_URL = "http://localhost:5000/api/auth";
const ORIGIN = "http://localhost:3000";

const testId = randomUUID();
const testPassword = randomBytes(16).toString("hex");

const registrationEmail =
  `registration-${testId}@skillenroll.test`;

const accounts = ["ADMIN", "INSTRUCTOR", "STUDENT"].map(
  (role) => ({
    id: randomUUID(),
    name: `Auth Test ${role}`,
    email: `${role.toLowerCase()}-${testId}@skillenroll.test`,
    password: testPassword,
    role,
  }),
);

// Create temporary accounts
before(async () => {
  const passwordHash = await bcrypt.hash(testPassword, 12);

  await prisma.user.createMany({
    data: accounts.map((account) => ({
      id: account.id,
      name: account.name,
      email: account.email,
      passwordHash,
      role: account.role,
      status: "ACTIVE",
    })),
  });
});

// Remove temporary accounts
after(async () => {
  try {
    await prisma.user.deleteMany({
      where: {
        OR: [
          {
            id: {
              in: accounts.map((account) => account.id),
            },
          },
          {
            email: registrationEmail,
          },
        ],
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

// Role-based authentication tests
for (const account of accounts) {
  test(`${account.role}: Login, profile and logout`, async () => {
    const login = await fetch(`${BASE_URL}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: ORIGIN,
      },
      body: JSON.stringify({
        email: account.email,
        password: account.password,
      }),
    });

    assert.equal(login.status, 200);

    const loginData = await login.json();

    assert.equal(loginData.success, true);
    assert.equal(loginData.data.role, account.role);

    // Verify authentication cookie
    const setCookie = login.headers.get("set-cookie");

    assert.ok(setCookie);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const cookie = setCookie.split(";")[0];

    // Verify profile
    const profile = await fetch(`${BASE_URL}/me`, {
      headers: {
        Cookie: cookie,
      },
    });

    assert.equal(profile.status, 200);

    const profileData = await profile.json();

    assert.equal(profileData.data.role, account.role);

    assert.equal(
      "passwordHash" in profileData.data,
      false,
    );

    // Logout
    const logout = await fetch(`${BASE_URL}/logout`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: ORIGIN,
      },
    });

    assert.equal(logout.status, 200);

    // Verify revoked session
    const revoked = await fetch(`${BASE_URL}/me`, {
      headers: {
        Cookie: cookie,
      },
    });

    assert.equal(revoked.status, 401);
  });
}

// Reject unauthenticated requests
test("Reject unauthorized request", async () => {
  const response = await fetch(`${BASE_URL}/me`);

  assert.equal(response.status, 401);
});

// Reject incorrect password
test("Reject invalid password", async () => {
  const response = await fetch(`${BASE_URL}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
    },
    body: JSON.stringify({
      email: accounts[0].email,
      password: "incorrect-password",
    }),
  });

  assert.equal(response.status, 401);
});

// CSRF origin protection
test("Reject untrusted origin", async () => {
  const response = await fetch(`${BASE_URL}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://untrusted.example",
    },
    body: JSON.stringify({}),
  });

  assert.equal(response.status, 403);
});

// Registration validation
test("Reject invalid registration data", async () => {
  const response = await fetch(`${BASE_URL}/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
    },
    body: JSON.stringify({
      name: "",
      email: "invalid-email",
      password: "123",
    }),
  });

  assert.equal(response.status, 400);
});

// Minimum password validation
test("Reject password shorter than 8 characters", async () => {
  const response = await fetch(`${BASE_URL}/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
    },
    body: JSON.stringify({
      name: "Test Student",
      email: registrationEmail,
      password: "1234567",
    }),
  });

  assert.equal(response.status, 400);
});

// Valid registration
test("Accept 8-character password and assign STUDENT role", async () => {
  const response = await fetch(`${BASE_URL}/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
    },
    body: JSON.stringify({
      name: "Test Student",
      email: registrationEmail,
      password: "Ab12!xyz",
    }),
  });

  assert.ok(response.ok);

  const user = await prisma.user.findUnique({
    where: {
      email: registrationEmail,
    },
  });

  assert.ok(user);
  assert.equal(user.role, "STUDENT");
  assert.equal(user.status, "ACTIVE");

  const validPassword = await bcrypt.compare(
    "Ab12!xyz",
    user.passwordHash,
  );

  assert.equal(validPassword, true);
});