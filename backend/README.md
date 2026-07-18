# PrepWise API

Nigeria's AI-Powered Study Assistant & Examination Success Platform — **backend**.

A production-styled Node.js/Express REST API backed by PostgreSQL (Prisma ORM, Neon-ready), with JWT + OAuth authentication, an AI service layer (OpenAI-powered, RAG-grounded), a CBT exam engine with auto-grading, gamification, Paystack/Flutterwave/Stripe billing, and role-based dashboards for students, parents, teachers, schools and admins.

This is the backend counterpart to the PrepWise static front-end in `../frontend` — they're now wired together (see the root `README.md` one level up for the combined quick start). Section 8 below still documents the connection points for reference.

---

## 1. Tech stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 18+, Express 4 |
| Database | PostgreSQL (designed for [Neon](https://neon.tech)), via Prisma ORM |
| Cache / rate-limit store | Redis (ioredis) |
| Auth | JWT access + refresh tokens, bcrypt, Google & Microsoft OAuth (Passport), TOTP 2FA |
| AI | OpenAI Chat Completions, with a lightweight RAG-style grounding layer against the question bank |
| Payments | Paystack, Flutterwave, Stripe (checkout + webhooks) |
| File storage | Cloudinary (buffer upload), OCR stub ready for Google Vision/Textract/Tesseract |
| Notifications | Email (Nodemailer/SMTP), SMS & WhatsApp (Twilio) |
| Validation | Zod |
| Docs | OpenAPI/Swagger UI at `/api/v1/docs` |
| Tests | Jest (unit tests for utils & validators included) |

## 2. Project structure

```
prepwise-backend/
├── prisma/
│   ├── schema.prisma        37-model database schema (see section 4)
│   └── seed.js              Demo data: plans, badges, subjects, questions, users, a school
├── src/
│   ├── app.js                Express app assembly (security, CORS, routes, error handling)
│   ├── server.js              Boot + graceful shutdown
│   ├── config/                env, Prisma client, Redis client, Passport strategies, Swagger spec
│   ├── middleware/            auth (JWT + RBAC), error handler, rate limiters, validation, uploads
│   ├── utils/                 logger, ApiError, asyncHandler, JWT helpers, email/SMS senders
│   ├── services/               ai, payment, gamification, cbt, notification, storage — the business logic layer
│   ├── controllers/            one per domain, called by routes
│   ├── routes/                 one per domain, mounted in routes/index.js
│   └── validators/             Zod schemas per domain
├── tests/                      Jest unit tests (utils + validators)
├── Dockerfile
├── docker-compose.yml          API + Postgres + Redis for local dev
├── .env.example
└── package.json
```

## 3. Quick start (local development)

### Option A — Docker Compose (fastest)

```bash
cp .env.example .env
docker compose up --build
```

This starts Postgres, Redis, runs migrations, seeds demo data, and boots the API on `http://localhost:4000`. Demo login: `student@prepwise.ng` / `Password123!` (also `parent@`, `teacher@`, `admin@`).

### Option B — Local Node + Neon Postgres

```bash
npm install
cp .env.example .env
# Edit .env: set DATABASE_URL to your Neon connection string (see neon.tech),
# and JWT_ACCESS_SECRET / JWT_REFRESH_SECRET to long random strings.

npx prisma migrate dev --name init   # creates tables
npm run seed                          # demo data
npm run dev                           # nodemon, http://localhost:4000
```

Visit `http://localhost:4000/api/v1/docs` for interactive API docs, or `http://localhost:4000/health` for a liveness check.

> **Note on this delivery environment:** `npx prisma generate` downloads a query-engine binary from `binaries.prisma.sh`. If you're running this in a sandboxed environment without general internet access, that download will fail — it works normally on your own machine, in CI, and on every hosting platform listed below, all of which have full internet access. The schema itself has been manually validated (relation graph checked, all 37 models cross-referenced) and the whole Express app (every route/controller/middleware file) was boot-tested with a mocked database client to confirm there are no wiring or syntax errors.

## 4. Database schema (Prisma)

`prisma/schema.prisma` models the full platform: `User` (with `Role`: STUDENT/PARENT/TEACHER/SCHOOL_ADMIN/ADMIN), `School` + `SchoolClass`, `Subject`/`Topic`/`Question`, the CBT engine (`Exam`/`ExamQuestion`/`ExamAttempt`/`ExamResponse`), `StudyPlan`/`StudyTask`, `Note`/`FlashcardDeck`/`Flashcard`, `LibraryResource`, `Video`, gamification (`GamificationProfile`/`Badge`/`UserBadge`), community (`CommunityPost`/`CommunityComment`/`StudyGroup`), `BlogPost`, billing (`Plan`/`Subscription`/`Payment`), `Notification`, `AiInteraction` (audit trail + personalization signal), `SupportTicket`, `Assignment`, and `AuditLog`.

Useful commands:

```bash
npx prisma studio          # visual DB browser
npx prisma migrate dev     # create & apply a new migration in dev
npx prisma migrate deploy  # apply pending migrations in production (no prompts)
npx prisma generate        # regenerate the client after editing schema.prisma
```

## 5. Environment variables

See `.env.example` for the full list with comments. Everything **not** related to `DATABASE_URL` / JWT secrets is optional in development — if a third-party credential is missing, the relevant service degrades gracefully into a "simulated" mode instead of crashing:

- No `OPENAI_API_KEY` → AI endpoints return a clearly-labeled simulated response.
- No Paystack/Flutterwave/Stripe keys → checkout returns a simulated reference instead of a real payment link.
- No `SMTP_HOST` → emails are logged to the console instead of sent.
- No Twilio credentials → SMS/WhatsApp messages are logged instead of sent.
- No Cloudinary credentials → file uploads return a simulated URL.

This means the full API is runnable and demoable with just a database connection.

## 6. Authentication model

- **Access tokens**: short-lived JWTs (15 min default), sent as `Authorization: Bearer <token>`.
- **Refresh tokens**: longer-lived (30 days), stored hashed-by-reference in the `RefreshToken` table, rotated on every use, set as an `httpOnly` cookie scoped to `/api/v1/auth` (and also returned in the response body for mobile/non-cookie clients).
- **OAuth**: Google & Microsoft via Passport strategies (`src/config/passport.js`), sharing the same account-creation path as email/password signup (`handleOAuthLogin` in `auth.controller.js`).
- **2FA**: TOTP via `speakeasy` + QR code provisioning (`qrcode`), optional per-user.
- **RBAC**: `requireRole('ADMIN', 'TEACHER')` middleware; a dedicated `ensureSelfOrLinkedParent` middleware makes sure a parent can only ever read data for their own linked children.

## 7. Key API groups

Full interactive reference: `GET /api/v1/docs` (Swagger UI) or `GET /api/v1/openapi.json`.

| Group | Base path | Highlights |
|---|---|---|
| Auth | `/api/v1/auth` | register, login, refresh, OAuth, 2FA, password reset |
| Users | `/api/v1/users` | profile, avatar upload, parent↔student linking |
| Subjects/Questions | `/api/v1/subjects`, `/api/v1/questions` | question bank browse/search, AI question generation |
| Exams (CBT) | `/api/v1/exams` | start/answer/submit/review a timed, auto-graded, randomized attempt; leaderboards |
| AI | `/api/v1/ai` | chat, homework-help (file upload + OCR stub), essay-check, flashcards, study-plan, exam-predictor |
| Study Plans | `/api/v1/study-plans` | manual plan/task CRUD (complements AI generation) |
| Library / Videos / Notes | `/api/v1/library`, `/api/v1/videos`, `/api/v1/notes` | resources, video lessons, notes & spaced-repetition flashcard review |
| Gamification | `/api/v1/gamification` | XP/level/streak, badges, leaderboard, daily check-in |
| Community | `/api/v1/community` | forum posts/comments, study groups |
| Blog | `/api/v1/blog` | SEO blog content, public read / admin write |
| Billing | `/api/v1/billing` | plans, Paystack/Flutterwave/Stripe checkout + verification |
| Webhooks | `/api/v1/webhooks` | provider webhook receivers (raw-body signature verified) |
| Notifications / Support | `/api/v1/notifications`, `/api/v1/support` | in-app notification inbox, support tickets (`POST /support/public` needs no auth — used by the frontend's Contact page) |
| Schools / Teachers / Parents | `/api/v1/schools`, `/teachers`, `/parents` | institution dashboard, class analytics, linked-child progress |
| Admin | `/api/v1/admin` | platform-wide metrics, audit log |

## 8. Connection points with the frontend (already wired)

The frontend in `../frontend` now calls this API for real via `frontend/js/api.js`. For reference, here's exactly how each piece connects:

1. `CLIENT_URL` (this backend's env var) must match wherever the frontend is served from — it's used for CORS and for links in emails.
2. `frontend/js/script.js`'s AI chat widget calls `POST /api/v1/ai/chat` when a token is present, falling back to canned offline replies otherwise.
3. `frontend/cbt-exam-engine.html`'s "Live Exams" section calls `GET /api/v1/exams` → `POST /api/v1/exams/:id/start` → `POST /api/v1/exams/attempts/:id/answer` → `POST /api/v1/exams/attempts/:id/submit`, alongside the original client-only demo quiz (which needs no backend).
4. `login.html` / `register.html` call `POST /api/v1/auth/login` / `/register`, storing the returned `accessToken` in `localStorage` and refreshing it via the httpOnly cookie on a 401.
5. `pricing.html`'s plan buttons call `POST /api/v1/billing/checkout` and redirect to the returned checkout URL (or a simulated reference if no payment provider keys are configured).
6. Each dashboard calls `/api/v1/gamification/me`, `/api/v1/exams/attempts/me`, `/api/v1/parents/children/:id/overview`, `/api/v1/teachers/me/students` + `/me/analytics`, and `/api/v1/schools/:id/dashboard` respectively, guarded by a client-side auth check that redirects to `login.html` if you're not logged in as the right role.
7. `contact.html` calls the no-auth `POST /api/v1/support/public` endpoint, which finds-or-creates a lightweight user record from the submitted email and files a support ticket.

See `frontend/README.md` section 3 for the full "real vs. simulated" feature table.

## 9. Deployment

### Render / Railway (recommended — simplest)

1. Push this repo to GitHub.
2. Create a new **Web Service**, connect the repo.
3. Build command: `npm install && npx prisma generate`
4. Start command: `npx prisma migrate deploy && node src/server.js`
5. Add all variables from `.env.example` in the dashboard's environment settings, with `DATABASE_URL` pointing at your Neon project.
6. Add a Redis instance (Render/Railway both offer managed Redis, or use Upstash) and set `REDIS_URL`.

### Google Cloud Run

```bash
gcloud builds submit --tag gcr.io/PROJECT_ID/prepwise-api
gcloud run deploy prepwise-api \
  --image gcr.io/PROJECT_ID/prepwise-api \
  --set-env-vars-file .env.yaml \
  --allow-unauthenticated
```

The included `Dockerfile` runs `prisma migrate deploy` on container start, so schema changes ship automatically with each deploy.

### Hostinger VPS

```bash
git clone <your-repo> && cd prepwise-backend
npm install --omit=dev
npx prisma generate
npx prisma migrate deploy
npm run seed   # first deploy only
pm2 start src/server.js --name prepwise-api   # or use the provided Dockerfile
```

Put Nginx in front for TLS + reverse proxy to port 4000.

### Neon (database)

This schema was designed around Neon from the start (serverless Postgres, generous free tier, matches the original spec). Create a project at neon.tech, copy the **pooled** connection string (for serverless/many-short-connections workloads) into `DATABASE_URL`, and run `npx prisma migrate deploy`.

## 10. Security notes

- Helmet for security headers, CORS locked to `CLIENT_URL`/`EXTRA_CORS_ORIGINS`, rate limiting (global + stricter on `/auth` and `/ai`).
- Passwords hashed with bcrypt (cost factor 12); refresh tokens rotated on every use and revocable.
- Payment webhook signatures are verified (`X-Paystack-Signature` HMAC-SHA512, Flutterwave `verif-hash`, Stripe's `stripe-signature`) before any subscription is activated — client-side `verify` calls are a UX nicety, never the source of truth.
- Role-based access control on every mutating route; parents can only ever read their own linked children's data.
- `AuditLog` model is in place for wiring up write-action logging as you harden the admin surface further.
- Nigeria Data Protection Act (NDPA) / GDPR-aware handling: personal data lives in clearly-scoped tables, and account deletion can cascade cleanly (`onDelete: Cascade` is set on all user-owned relations).

## 11. Testing

```bash
npm test
```

Included unit tests cover the JWT helper round-trip, `ApiError` status-code helpers, and Zod validators for auth/questions. Extend `tests/` with integration tests (Supertest is already installed) against a disposable test database as the API surface grows.

---

© PrepWise. Built for Nigeria, ready for Africa.
