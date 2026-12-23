SkillEnroll — Backend API
SkillEnroll is a full-stack course discovery and enrollment application built as a web development hiring assessment. This repository contains its Express REST API. The Next.js frontend is maintained in the separate `skillenroll-client` repository.
Features
Email/password registration, login, session/profile lookup and logout.
Google identity verification with a login nonce.
Administrator, instructor and student role-based access.
Category and course management, published course listing.
Enrollment and payment history scoped to authenticated users.
SSLCommerz sandbox checkout and server-side payment verification.
Instructor approval and completion of enrollments.
Technology
Node.js 24, Express 5, TypeScript, PostgreSQL (Neon), Prisma ORM 7.10.1, Zod, bcryptjs, JWT, Helmet, CORS, cookie-parser, Multer and express-rate-limit.
Local setup
Install Node.js 24 and npm, and create a dedicated PostgreSQL database for development or assessment. Clone this repository and run:
```bash
npm ci
```
Copy the local environment template:
```cmd
copy .env.example .env
```
On macOS/Linux, use `cp .env.example .env`.
Environment configuration
Variable	Description
`NODE_ENV`	`development` locally; `production` on an HTTPS deployment.
`PORT`	HTTP port; defaults to 5000 in local configuration.
`PUBLIC_API_URL`	Reachable backend origin, without `/api`.
`CLIENT_URL`	Exact allowed frontend origin.
`UPLOAD_DIR`	Runtime upload directory, normally `uploads`.
`DATABASE_URL`	PostgreSQL connection URL used by the application (pooled on Neon).
`DIRECT_URL`	Direct PostgreSQL connection URL used by the Prisma configuration.
`ADMIN_NAME`	Seed administrator name.
`ADMIN_EMAIL`	Seed administrator email.
`ADMIN_PASSWORD`	Seed administrator password; choose a strong, unique value.
`JWT_SECRET`	Secret for signing authentication tokens.
`GOOGLE_CLIENT_ID`	Google OAuth web client ID, matching the frontend configuration.
`SSLCOMMERZ_STORE_ID`	SSLCommerz sandbox store ID.
`SSLCOMMERZ_STORE_PASSWORD`	SSLCommerz sandbox store password.
Use your own credentials and keep the real `.env` file outside version control. Generate a JWT secret locally with:
```bash
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```
Store the output privately in `JWT_SECRET`. Do not publish the output.
Database initialization
Prisma configuration is stored in `prisma7.config.ts`. The schema is in `prisma/` and migration history is in `prisma/migrations/`.
For a new, dedicated database, apply the committed migrations and generate the client:
```bash
npx prisma migrate deploy
npx prisma generate
```
Inspect `prisma/seed.ts` for seed-specific variables and behavior, set any required values, and seed the disposable assessment database:
```bash
npm run db:seed
```
Do not reseed an existing shared database without reviewing whether the seed script overwrites accounts or other records.
Run the server
```bash
npm run dev
```
Health endpoint: http://localhost:5000/api/health
The companion Next.js application is normally available at http://localhost:3000.
API overview
Method / path	Purpose
`GET /api/health`	API/database health check
`POST /api/auth/register`	Register a student
`POST /api/auth/login`	Sign in
`GET /api/auth/me`	Get the authenticated user
`POST /api/auth/logout`	Sign out
`POST /api/auth/google/nonce`	Create a Google login challenge
`POST /api/auth/google`	Verify a Google credential and sign in
`GET /api/courses`	Browse published courses
`GET /api/admin/users`	Administrator user management listing
`GET /api/enrollments/admin`	Administrator enrollment listing
`GET /api/enrollments/instructor`	Instructor-scoped enrollment listing
`GET /api/enrollments/mine`	Student enrollment history
`GET /api/payments/admin`	Administrator payment listing
`GET /api/payments/mine`	Student payment history
`POST /api/payments/checkout`	Start sandbox checkout
`POST /api/payments/sslcommerz/ipn`	Handle a payment gateway notification
Protected routes require authentication and the appropriate role. The browser uses the authentication cookie via the frontend API rewrite. Payment success is determined by server-side gateway verification rather than by the browser redirect alone.
Tests
Run the following checks:
```bash
npm run typecheck
npm run build
node --experimental-strip-types --test tests/commerce-policy.test.mjs
```
With a running API and an isolated test database configured as required by `tests/auth.test.mjs`, run:
```bash
npm run test:auth
```
The default `npm test` script is a placeholder; use the specific commands above. The assessment has been manually checked for role-based GET access, duplicate checkout rejection and logout. Cross-instructor ownership should also be checked with separate instructor accounts.
Deployment
Provide the environment variables through the hosting platform, with HTTPS origins for both services.
Install locked dependencies (including development dependencies in the build stage), run the production build, apply pending migrations in the release stage, then start the server.
Keep uploaded files on persistent storage, and configure a public API URL reachable by the browser and payment gateway.
Register the deployed frontend origin with Google OAuth.
Use sandbox payment credentials only for the assessment; configure callback reachability and verify the complete payment flow.
Keep database credentials, JWT signing secrets and gateway passwords private. Never use the public demo administrator shortcut with real customer data or a production database.
```bash
npm ci
npm run build
npx prisma migrate deploy
npm run start
```
Run migrations for the intended deployment database only. A fresh database may also require reviewed, one-time seeding.
Related repository
See the `skillenroll-client` repository for the frontend, reviewer sign-in and UI routes.