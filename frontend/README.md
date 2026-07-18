# PrepWise — Frontend

Learn Smarter. Prepare Better. Succeed With Confidence.

A complete, production-styled **static front-end** for PrepWise: 26 fully-linked HTML pages, a shared design system, and full integration with the PrepWise backend API (in `../backend`) for auth, AI features, the CBT engine, billing, gamification, and all four dashboards.

> This is one half of the full-stack delivery. See the root `README.md` (one level up) for how to run this alongside the backend with a single `docker compose up`.

---

## 1. What's included

```
frontend/
├── index.html                  Homepage
├── about.html
├── ai-study-assistant.html
├── homework-helper.html
├── cbt-exam-engine.html        Anonymous demo quiz + real "Live Exams" (logged in)
├── question-bank.html
├── past-questions.html
├── exam-predictor.html
├── study-planner.html
├── digital-library.html
├── video-learning.html
├── notes.html
├── gamification.html           Real leaderboard + personal stats when reachable
├── community.html
├── pricing.html                 Real Paystack/Flutterwave/Stripe checkout when logged in
├── blog.html / blog-post.html   Real posts when the API has them, static fallback otherwise
├── faq.html
├── contact.html                 Real ticket creation (no login required)
├── login.html / register.html   Real auth, redirects to the right dashboard by role
├── student-dashboard.html
├── parent-dashboard.html
├── teacher-dashboard.html
├── school-dashboard.html
├── 404.html
├── partials/header.html, footer.html   Source of truth — see section 2
├── build-includes.js             Inlines the partials above into every page
├── css/style.css
├── js/api.js                    🔌 The API client — see section 2
├── js/script.js                 All shared UI + integration logic
├── images/, favicon.ico, apple-touch-icon.png, og-image.png
├── site.webmanifest, robots.txt, sitemap.xml
```

## 2. Header & footer: inlined at build time (works with zero server)

Every page's header and footer are **inlined directly into the HTML** — not fetched at runtime. This matters because opening a static site by double-clicking `index.html` (`file://...`) blocks `fetch()` calls for security reasons in every browser; a fetch-based include would leave you with no nav, no footer, no search, no AI chat widget, nothing. Inlining means the site is fully functional the moment you open any page, on any host, or no host at all.

`partials/header.html` and `partials/footer.html` remain the **single source of truth** — edit those, then re-run:

```bash
node build-includes.js
```

This finds the `<!-- BEGIN:header --> ... <!-- END:header -->` and `<!-- BEGIN:footer --> ... <!-- END:footer -->` marker comments in all 26 pages and replaces the content between them with the latest partial content. It's idempotent (safe to run repeatedly) and requires no dependencies beyond Node's built-in `fs`/`path` modules. **Always re-run this after editing a partial** — editing `partials/header.html` alone won't change anything until you do.

**What "works with zero server" actually covers:** opening any page via `file://` now gives you full navigation, footer, dark mode, search, the CBT demo quiz, and the AI chat widget's offline fallback replies — all client-side, no backend required. Anything that genuinely needs the backend (real login, real AI answers, checkout, dashboards) will correctly show a "could not reach the API" message when opened via `file://`, because browsers send `Origin: null` for local files and the API's CORS policy — deliberately — doesn't special-case that. This isn't a bug to work around: it's the same trust boundary that stops *any* HTML file on a visitor's computer from silently calling your API. Serve the site over `http(s)` (section 6) to use the real backend-integrated features.

## 3. How it talks to the backend — `js/api.js`

Every page loads `js/api.js` before `js/script.js`:

```html
<script src="js/api.js"></script>
<script src="js/script.js"></script>
```

`js/api.js` exposes `window.PrepWiseAPI` — a small fetch wrapper with:
- Token storage in `localStorage` (`prepwise_access_token`, `prepwise_user`)
- Automatic `Authorization: Bearer` header injection
- One automatic silent refresh-and-retry on a 401 (using the backend's httpOnly refresh cookie)
- Grouped helpers matching the backend's route groups: `Auth`, `AI`, `Exams`, `Questions`, `Subjects`, `Library`, `Videos`, `Notes`, `StudyPlans`, `Gamification`, `Community`, `Blog`, `Billing`, `Support`, `Schools`, `Teachers`, `Parents`, `Users`.

**To point this at a deployed backend**, either edit the constant at the top of `js/api.js`:

```js
const API_BASE_URL = (global.PREPWISE_API_BASE_URL || "http://localhost:4000/api/v1");
```

or set `window.PREPWISE_API_BASE_URL = "https://api.prepwise.ng/api/v1";` in an inline `<script>` before `js/api.js` loads on every page (a quick `sed` across the HTML files works well for this).

## 4. What's really wired up vs. what gracefully falls back

| Feature | Behaviour |
|---|---|
| Register / Login / Logout | **Real** — calls `/auth/register` \| `/login` \| `/logout`, stores the token, redirects to the correct dashboard by role |
| Nav (guest vs. logged-in) | **Real** — `partials/header.html` shows a user menu (avatar, dashboard link, logout) once a token exists |
| AI chat bubble | **Real** when logged in (`/ai/chat`, RAG-grounded); falls back to canned pattern-matched replies when logged out or the API is unreachable, with a note nudging the visitor to log in |
| CBT Exam Engine | The original 4-question anonymous demo **always works client-side** (no backend needed, great for marketing); a new **"Live Exams"** section below it fetches real exams, starts a real timed attempt, and submits for real auto-grading — for logged-in users |
| Pricing checkout | **Real** — `/billing/checkout` when logged in (redirects to the returned Paystack/Flutterwave/Stripe link, or a simulated reference if no provider keys are configured on the backend); logged-out visitors are sent to `register.html` first |
| Contact form | **Real** — public `/support/public` endpoint, no login required |
| Gamification leaderboard | **Real** — `/gamification/leaderboard` (public) and `/gamification/me` (your stats, if logged in); falls back to the static sample table if the API is unreachable |
| Blog | **Real** — `/blog` list and `/blog/:slug` detail (via `blog-post.html?slug=...`); falls back to the static sample article if the API has no posts yet |
| Teacher AI tools | **Real** — Lesson Planner uses `/ai/chat`, Question Generator uses `/questions/ai-generate` and saves straight to the question bank |
| Four dashboards | **Real** — each is guarded by `requireAuthOrRedirect()` (redirects to `login.html` if you're not logged in as the right role) and loads real stats from `/gamification/me`, `/exams/attempts/me`, `/parents/children/:id/overview`, `/teachers/me/*`, `/schools/:id/dashboard` |
| Site search (⌘K) | Still a small hardcoded client-side index — intentionally left as-is since it only searches this site's own pages |
| Newsletter signup | Still simulated — no backend model for email marketing was in scope; wire up Mailchimp/SendGrid or a new backend endpoint if you need this for real |

Every real integration degrades gracefully: if the backend is unreachable, public pages keep working from their static content, and authenticated pages redirect to login rather than showing a broken page.

## 5. Design system

- **Colors, type and components** live in `css/style.css` as CSS custom properties.
- **Typography:** Sora (headings), Inter (body), JetBrains Mono (stats, timers, scores).
- **Dark mode:** toggle in the header; preference remembered via `localStorage`.
- **Signature motif:** the "Readiness Ring" and circuit-thread dividers, echoing the logo's circuit icon.
- **Accessibility:** skip-to-content link, visible focus states, adjustable font size, reduced-motion support.

## 6. Deploying standalone (frontend only)

Still works as a pure static site if you only want the marketing/demo experience — see the root README for deploying frontend + backend together. Any static host works (Vercel, Render Static Site, Hostinger, Google Cloud Storage) — just remember to point `js/api.js` at your deployed backend URL first (section 2), and update the CORS `CLIENT_URL` on the backend to match your frontend's real domain.

Before going live, also update:
- `https://www.prepwise.ng/` → your real domain in every `<link rel="canonical">`, Open Graph/Twitter tag, `robots.txt` and `sitemap.xml`.
- Contact details in `partials/footer.html` and `contact.html` if they change.

---

© PrepWise. Built for Nigeria, ready for Africa.
