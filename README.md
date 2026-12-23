# SkillEnroll — Backend API

SkillEnroll is a full-stack course discovery and enrollment application built as a web development hiring assessment.

This repository contains its Express REST API. The Next.js frontend is maintained in the separate `skillenroll-client` repository.

## Features

- Email/password registration and login.
- JWT-based authentication.
- HTTP-only cookie-based authentication.
- Google sign-in with ID token and login nonce verification.
- Role-based access control (RBAC).
- Administrator, instructor and student role-based access.
- Course and category management.
- Published course listing.
- User-scoped enrollment and payment history.
- SSLCommerz sandbox payment integration.
- Server-side payment verification.
- Duplicate checkout prevention.
- Instructor approval and completion of enrollments.
- Input validation and centralized error handling.
- API rate limiting.
- Course image upload management.

## Technology Stack

| Technology | Version / Purpose |
|---|---|
| Node.js | 24 |
| Express.js | 5.3.0 |
| TypeScript | Type-safe development |
| PostgreSQL | Relational database |
| Neon | Cloud PostgreSQL database |
| Prisma ORM | 7.10.1 |
| Zod | Input validation |
| bcryptjs | Password hashing |
| JSON Web Token | Authentication |
| Helmet | HTTP security headers |
| CORS | Cross-origin request configuration |
| cookie-parser | Cookie parsing |
| Multer | File uploads |
| express-rate-limit | API rate limiting |
| Google Auth Library | Google authentication |
| SSLCommerz | Sandbox payment integration |

## Project Structure

```text
skillenroll-server/
├── prisma/
│   ├── migrations/
│   ├── models/
│   │   ├── category.prisma
│   │   ├── course.prisma
│   │   ├── enrollment.prisma
│   │   ├── payment.prisma
│   │   └── user.prisma
│   ├── enums.prisma
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── config/
│   ├── middleware/
│   ├── modules/
│   │   ├── auth/
│   │   ├── categories/
│   │   ├── commerce/
│   │   ├── courses/
│   │   ├── dashboard/
│   │   └── users/
│   ├── types/
│   ├── utils/
│   ├── app.ts
│   └── server.ts
├── tests/
│   ├── auth.test.mjs
│   └── commerce-policy.test.mjs
├── uploads/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── prisma7.config.ts
├── tsconfig.json
└── README.md
```

## Prerequisites

Before running the backend, make sure you have:

- Node.js 24
- npm
- Git
- PostgreSQL database
- Neon account (if using cloud PostgreSQL)
- Google OAuth client ID (optional for email/password authentication)
- SSLCommerz sandbox credentials (required for payment testing)

## Local Development

### 1. Install Dependencies

Clone this repository, open its directory and run:

```bash
npm ci
```

### 2. Configure Environment Variables

For Windows:

```cmd
copy .env.example .env
```

For macOS/Linux:

```bash
cp .env.example .env
```

Configure the following variables in your `.env` file:

```env
NODE_ENV=development
PORT=5000

PUBLIC_API_URL=http://localhost:5000
CLIENT_URL=http://localhost:3000

UPLOAD_DIR=uploads

DATABASE_URL=""
DIRECT_URL=""

ADMIN_NAME="SkillEnroll Admin"
ADMIN_EMAIL="admin@skillenroll.test"
ADMIN_PASSWORD=""

JWT_SECRET=""

GOOGLE_CLIENT_ID=""

SSLCOMMERZ_STORE_ID=""
SSLCOMMERZ_STORE_PASSWORD=""
```

### Environment Variable Reference

| Variable | Description |
|---|---|
| `NODE_ENV` | Application environment |
| `PORT` | Backend server port |
| `PUBLIC_API_URL` | Public backend URL without `/api` |
| `CLIENT_URL` | Allowed frontend origin |
| `UPLOAD_DIR` | Runtime file upload directory |
| `DATABASE_URL` | Application PostgreSQL connection URL |
| `DIRECT_URL` | Direct connection URL for Prisma migrations |
| `ADMIN_NAME` | Seed administrator name |
| `ADMIN_EMAIL` | Seed administrator email |
| `ADMIN_PASSWORD` | Seed administrator password |
| `JWT_SECRET` | JWT signing secret |
| `GOOGLE_CLIENT_ID` | Google OAuth web application client ID |
| `SSLCOMMERZ_STORE_ID` | SSLCommerz sandbox store ID |
| `SSLCOMMERZ_STORE_PASSWORD` | SSLCommerz sandbox store password |

### 3. Generate JWT Secret

Generate a random JWT secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

Store the generated value in `JWT_SECRET`.

Keep the actual `.env` file private and outside version control.

## Database Configuration

SkillEnroll uses PostgreSQL with Prisma ORM.

The Prisma configuration is stored in:

```text
prisma7.config.ts
```

The database schema and migrations are stored in:

```text
prisma/
prisma/migrations/
```

### 1. Apply Database Migrations

Configure `DATABASE_URL` and `DIRECT_URL` in the `.env` file.

Apply all pending committed migrations to your dedicated database:

```bash
npx prisma migrate deploy
```

### 2. Generate Prisma Client

```bash
npx prisma generate
```

### 3. Seed Database

Before seeding, configure the administrator credentials and inspect `prisma/seed.ts` for any additional requirements.

Run:

```bash
npm run db:seed
```

> Do not reseed an existing shared or production database without reviewing whether the seed script overwrites existing accounts or records.

## Run the Backend Server

Start the development server:

```bash
npm run dev
```

Backend URL:

http://localhost:5000

Health check endpoint:

http://localhost:5000/api/health

Frontend URL:

http://localhost:3000

## System Architecture

```text
Next.js Frontend
        |
        v
Express REST API
        |
        v
Authentication Middleware
        |
        v
Role-Based Access Control
        |
        v
Controllers / Services
        |
        v
Prisma ORM
        |
        v
PostgreSQL Database
```

For payment processing, the backend communicates with SSLCommerz Sandbox and verifies payment information before updating enrollment and payment records.

## Database Models

| Model | Purpose |
|---|---|
| User | Administrator, instructor and student accounts |
| Category | Course categories |
| Course | Course information and instructor ownership |
| Enrollment | Student course enrollment records |
| Payment | Payment transactions and verification status |

## User Roles and Permissions

### Administrator

- Access administrative dashboard.
- Manage users.
- Manage categories.
- Review course records.
- View enrollment records.
- View payment records.

### Instructor

- Access instructor dashboard.
- Create and manage own courses.
- View students enrolled in own courses.
- Approve paid enrollments.
- Mark approved enrollments as completed.

### Student

- Access student dashboard.
- Browse published courses.
- Enroll in available courses.
- Make sandbox payments.
- View own enrollments.
- View own payment history.

Protected endpoints enforce authentication, role permissions and resource-specific access controls.

## API Documentation

Base URL:

```text
http://localhost:5000/api
```

### Health Check

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | API and database health check |

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register` | Register a student |
| POST | `/auth/login` | User login |
| GET | `/auth/me` | Get authenticated user |
| POST | `/auth/logout` | User logout |
| POST | `/auth/google/nonce` | Generate Google login challenge |
| POST | `/auth/google` | Verify Google credential and authenticate |

### Courses

| Method | Endpoint | Description |
|---|---|---|
| GET | `/courses` | Get published courses |
| GET | `/courses/details/:slug` | Get published course details |
| GET | `/courses/admin` | Administrator course listing |
| GET | `/courses/mine` | Instructor-owned course listing |
| GET | `/courses/mine/:id` | Get instructor-owned course details |
| POST | `/courses` | Create an instructor-owned course |
| PATCH | `/courses/:id` | Update an instructor-owned course |
| DELETE | `/courses/:id` | Delete an eligible instructor-owned course |

### User Management

| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/users` | Administrator user listing |

### Enrollments

| Method | Endpoint | Description |
|---|---|---|
| GET | `/enrollments/admin` | All enrollment records |
| GET | `/enrollments/instructor` | Instructor-scoped enrollments |
| GET | `/enrollments/mine` | Student enrollment history |
| GET | `/enrollments/mine/course/:courseId` | Get current student's course enrollment |
| PATCH | `/enrollments/:id/status` | Update enrollment status |
| POST | `/enrollments/:id/cancel` | Cancel an eligible enrollment |

### Payments

| Method | Endpoint | Description |
|---|---|---|
| GET | `/payments/admin` | Administrator payment listing |
| GET | `/payments/mine` | Student payment history |
| POST | `/payments/checkout` | Initiate sandbox checkout |
| POST | `/payments/admin/:id/refresh` | Administrator payment status refresh |
| POST | `/payments/mine/:id/refresh` | Student payment status refresh |
| POST | `/payments/sslcommerz/ipn` | SSLCommerz notification |
| POST | `/payments/sslcommerz/success` | Success callback |
| POST | `/payments/sslcommerz/fail` | Failure callback |
| POST | `/payments/sslcommerz/cancel` | Cancellation callback |

## Enrollment Lifecycle

```text
PENDING
   |
   | Verified Payment
   v
PAID
   |
   | Instructor Approval
   v
APPROVED
   |
   | Course Completion
   v
COMPLETED
```

Eligible pending enrollments may also transition to `CANCELLED`.

Enrollment status transitions are validated by the backend. Instructor approval and completion use a conditional database update that checks the enrollment ID, course instructor ID and required previous status together. An inaccessible enrollment or invalid transition returns HTTP 409 without distinguishing between the two conditions.

## Payment Statuses

| Status | Description |
|---|---|
| PENDING | Payment initiated but not verified |
| PAID | Payment successfully verified |
| FAILED | Payment failed |
| CANCELLED | Payment cancelled |
| REVIEW | Payment requires manual review |

## Payment Workflow

1. Student selects a published course.
2. Backend checks authentication and enrollment eligibility.
3. Backend validates the course price.
4. Backend creates or associates the required payment and enrollment records.
5. Student is redirected to SSLCommerz Sandbox.
6. SSLCommerz sends payment notification or callback.
7. Backend verifies the payment with the gateway.
8. Backend updates payment and enrollment status.
9. Instructor approves the paid enrollment.

Payment success is determined by server-side verification, not by the browser redirect alone.

## Security Features

- Password hashing using bcryptjs.
- JWT-based authentication.
- HTTP-only authentication cookies.
- Token version-based session invalidation.
- Role-based access control.
- Protected API endpoints.
- Resource ownership validation.
- Google login nonce verification.
- Trusted-origin request validation.
- CORS configuration.
- Helmet security headers.
- Rate limiting.
- Zod request validation.
- Server-side payment verification.
- Duplicate checkout prevention.
- Environment-based secret management.

## Available Commands

| Command | Description |
|---|---|
| `npm ci` | Install locked dependencies |
| `npm run dev` | Start development server |
| `npm run typecheck` | Run TypeScript checks |
| `npm run build` | Generate Prisma Client and compile TypeScript |
| `npm run start` | Start production server |
| `npm run db:seed` | Seed database |
| `npm run test:auth` | Run authentication tests |
| `npx prisma generate` | Generate Prisma Client |
| `npx prisma migrate deploy` | Apply pending migrations |

## Testing

### TypeScript Verification

```bash
npm run typecheck
```

### Production Build Verification

```bash
npm run build
```

### Authentication Tests

Start the backend server with an isolated test database configured according to `tests/auth.test.mjs`.

Run:

```bash
npm run test:auth
```

### Commerce Policy Tests

```bash
node --experimental-strip-types --test tests/commerce-policy.test.mjs
```

### Verified Test Results

| Test | Result |
|---|---|
| TypeScript type checking | Passed |
| Production build | Passed |
| Authentication tests | 7/7 Passed in an earlier test run |
| Commerce policy tests | 12/12 Passed |
| Instructor role-based GET access | 10/10 Passed |
| Administrator role-based GET access | 10/10 Passed |
| Duplicate checkout prevention | Passed |
| Logout session invalidation | Passed |
| Course read ownership (manual) | 4/4 Passed |
| Course update and delete ownership (manual) | 4/4 Passed |
| Enrollment approval ownership (manual) | 2/2 Passed |
| Enrollment completion ownership (manual) | 2/2 Passed |

### Manual Ownership Test Results

| Scenario | Expected | Actual | Result |
|---|---|---|---|
| Own course appears in managed course listing | Included | Included | Passed |
| Other instructor's course appears in managed course listing | Excluded | Excluded | Passed |
| Access own managed course details | 200 | 200 | Passed |
| Access another instructor's managed course details | 403 or 404 | 404 | Passed |
| Update own dummy course | Successful update | 200; title verified | Passed |
| Update another instructor's dummy course | Rejected | 404 | Passed |
| Delete own dummy course | Successful deletion | 200; subsequent lookup 404 | Passed |
| Delete another instructor's dummy course | Rejected | 404 | Passed |
| Approve another instructor's paid demo enrollment | Rejected | 409; status remained PAID | Passed |
| Approve own paid demo enrollment | 200; APPROVED | 200; APPROVED | Passed |
| Complete another instructor's approved demo enrollment | Rejected | 409; status remained APPROVED | Passed |
| Complete own approved demo enrollment | 200; COMPLETED | 200; COMPLETED | Passed |

**Total: 12/12 manual ownership scenarios passed.**

Two different instructor accounts were used. The foreign dummy course was verified from its owner's account after the update and delete attempts: its title and draft status remained unchanged. Enrollment status was checked before and after the authorized transitions and after each unauthorized attempt.

The 409 responses are deliberate in the current enrollment status implementation; they indicate an inaccessible enrollment or a disallowed transition. The tests also confirmed that the authorized owner could perform the same valid transitions.

These are observed results from the local assessment environment. They are not a comprehensive security audit or a substitute for testing after deployment.

The default `npm test` script is a placeholder. Use the specific test commands documented above.

## Production Deployment

Before deploying the backend:

1. Configure the production environment variables.
2. Set `NODE_ENV=production`.
3. Configure the deployed frontend URL in `CLIENT_URL`.
4. Configure the deployed backend URL in `PUBLIC_API_URL`.
5. Configure PostgreSQL connection URLs.
6. Configure strong private authentication secrets.
7. Configure Google OAuth for the deployed frontend origin.
8. Use HTTPS.
9. Configure persistent upload storage.
10. Ensure SSLCommerz callbacks can reach the backend.

### Install Dependencies

```bash
npm ci
```

Development dependencies must be available during the build stage.

### Build the Application

```bash
npm run build
```

### Apply Database Migrations

```bash
npx prisma migrate deploy
```

Run migrations against the intended deployment database only. On a fresh database, review the seed script and seed once if needed.

### Start Production Server

```bash
npm run start
```

The production server runs the compiled JavaScript from the `dist/` directory.

## Environment and Security Notes

- Never commit the actual `.env` file.
- Never publish database credentials.
- Keep JWT signing secrets private.
- Keep payment gateway credentials private.
- Use SSLCommerz Sandbox for assessment purposes.
- Do not use a public demo administrator account with real customer data.
- Use a dedicated disposable database for public assessment demos.
- Rotate previously exposed database, JWT and payment gateway credentials before deployment. Do not reuse them in production.
- Verify authentication, permissions and payment callbacks after deployment.

## Related Repository

- `skillenroll-client` — Next.js Frontend
- `skillenroll-server` — Express Backend API

See the frontend repository for user interface configuration, application routes and reviewer sign-in instructions.

## Author

**Md Abu Sayed**

Full-stack Web Developer

## Project Purpose

This project was developed as a full-stack web development hiring assessment to demonstrate:

- REST API development.
- Relational database design.
- Backend authentication and authorization.
- Prisma ORM integration.
- Payment gateway integration.
- Modular application architecture.
- API testing and validation.
- Production deployment preparation.
