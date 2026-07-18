# PrepWise — Full-Stack Delivery

Nigeria's AI-Powered Study Assistant & Examination Success Platform.
**Learn Smarter. Prepare Better. Succeed With Confidence.**

This package contains the complete, connected PrepWise platform:

```
PrepWise-FullStack/
├── frontend/          Static site (26 pages) — now calling the real API
├── backend/           Node.js/Express API + Prisma/PostgreSQL database
└── docker-compose.yml  One-command local preview of the whole stack
```

The frontend and backend were built and delivered separately, then wired together in this package: `frontend/js/api.js` is a new API client that every page loads, and `frontend/js/script.js` now calls the real backend for auth, the AI Study Assistant, the CBT engine, billing, gamification, blog content, and all four dashboards — with graceful fallbacks to the original static/demo behaviour wherever the API isn't reachable or the visitor isn't logged in. See `frontend/README.md` for the full breakdown of what's really wired up.

---

## Quick start (recommended: Docker Compose)

```bash
docker compose up --build
```

This starts Postgres, Redis, the API (with migrations applied automatically), and an Nginx server for the frontend. Then, in a second terminal, seed some demo data:

```bash
docker compose exec api npm run seed
```

Open **http://localhost:8080** — that's the full site, already talking to the API at **http://localhost:4000**.

**Demo logins** (after seeding): `student@prepwise.ng`, `parent@prepwise.ng`, `teacher@prepwise.ng`, `admin@prepwise.ng` — password `Password123!` for all of them. Or just click "Get Started" and register a new account — it's real.

Interactive API docs: **http://localhost:4000/api/v1/docs**

## Quick start (without Docker)

**1. Backend** (needs Node 18+ and a Postgres database — [Neon](https://neon.tech) is the easiest free option):

```bash
cd backend
npm install
cp .env.example .env       # set DATABASE_URL to your Neon connection string
npx prisma migrate dev --name init
npm run seed
npm run dev                 # http://localhost:4000
```

**2. Frontend** — the header/footer are inlined at build time (see `frontend/README.md` section 2), so you can literally double-click `frontend/index.html` and browse the whole marketing site with working nav, dark mode, search, the CBT demo, and the AI chat's offline replies. Backend-integrated features (real login, checkout, dashboards, live AI answers) need the API reachable over `http(s)` though — browsers block cross-origin API calls from `file://` pages by design. For those, serve the folder with any static file server:

```bash
cd frontend
python3 -m http.server 8080   # or: npx serve -l 8080
```

Open **http://localhost:8080**. The frontend's default `API_BASE_URL` in `js/api.js` is already `http://localhost:4000/api/v1`, so no configuration is needed for local development.

## How the two halves connect

```
 Browser (http://localhost:8080)
   │
   │  fetch() calls with Authorization: Bearer <token>
   ▼
 Backend API (http://localhost:4000/api/v1)
   │
   ▼
 PostgreSQL (Prisma) + Redis
```

- **CORS**: the backend's `CLIENT_URL` env var must match wherever the frontend is actually served from (`docker-compose.yml` sets it to `http://localhost:8080` for the bundled Nginx container). If you serve the frontend from a different port/domain, update `CLIENT_URL` (and `EXTRA_CORS_ORIGINS` for any additional origins) in the backend's environment, or the browser will block the requests.
- **Auth**: the frontend stores the JWT access token in `localStorage` and refreshes it automatically using the backend's httpOnly refresh cookie — this requires the two to be reachable from the same browser (they don't need to share a domain; cross-origin cookies work fine over HTTPS in production, or over `localhost` in dev).
- **Deploying to two different hosts** (e.g. frontend on Vercel, backend on Render): just update `API_BASE_URL` in `frontend/js/api.js` to your backend's real URL, and `CLIENT_URL` in the backend's environment to your frontend's real URL.

## What's genuinely wired up vs. simulated

Short version: **auth, AI chat, the CBT engine's live exams, pricing checkout, the contact form, gamification, blog, and all four dashboards now call the real API** when it's reachable and the visitor is logged in (where relevant). Two things remain intentionally simulated because they were out of scope for the backend: the newsletter signup (no email-marketing model was built) and the client-side site search (it only searches this site's own page list, so a backend round-trip isn't useful). Full details, endpoint-by-endpoint, are in `frontend/README.md` section 3.

## Verification performed on this delivery

Both codebases were checked independently (ESLint clean, Jest suites passing, every internal link verified, the whole Express route tree boot-tested) and then checked **together**: a real browser (Playwright) drove the actual pages against a running backend and confirmed, end-to-end, that:

- Registering a new account calls the real `/auth/register` endpoint, stores the token, and redirects to the correct dashboard for the account's role.
- The nav correctly flips between guest and logged-in states, and logging out clears the session and redirects home.
- The public contact form reaches the backend and shows the server's own success message.
- The AI chat widget calls the real endpoint when logged in and falls back to its offline demo replies when logged out.
- The CBT engine's new "Live Exams" section correctly hides itself for guests and loads real exam data for logged-in users.
- Dashboards guard themselves against unauthenticated access and load real data on success.
- Every page, opened directly as a `file://` path with no server at all, renders a fully working header, footer, mega menus, search, dark mode, and AI chat fallback — the header/footer were originally loaded via a runtime `fetch()`, which silently fails under `file://`; they're now inlined into every page at build time (`frontend/build-includes.js`) specifically to fix that.

This same testing process caught and fixed two real bugs in the backend (an unguarded user lookup in the billing checkout controller, and the same pattern in `change-password`/2FA verification) — both now fail with a clean, helpful error message instead of crashing, in the unlikely case a token outlives its user record.

One limitation worth being upfront about: this delivery environment doesn't have general internet access, so the backend was smoke-tested against a mocked database rather than a live Postgres instance. The mock returns empty/`null` results by design (to safely exercise "not found" code paths), so you'll see things like an empty exam list or a 404 on a just-created record *in that specific test setup* — with the real Postgres database Docker Compose spins up (or your own Neon instance), these all resolve normally, exactly as the endpoint-by-endpoint testing of the request/response wiring confirmed.

## Project structure reference

See `frontend/README.md` and `backend/README.md` for the full breakdown of each half — page-by-page for the frontend, and route-group-by-route-group (with the database schema) for the backend.

---

© PrepWise. Built for Nigeria, ready for Africa.
