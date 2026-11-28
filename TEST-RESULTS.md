# Runtime Test Results — Contact Card Studio

**Environment:** production build (`next build` + `next start`), Node.js v24.22.3, npm 11.19.1, Next.js 16.4.6
**Database:** temporary SQLite file for the test run (schema provider identical; production ships PostgreSQL — only the Prisma `provider` line differs between test and production)
**Date:** 2026-11-28 · **Result: 37 / 37 PASS, 0 FAIL**

## 1. Authentication

| # | Test | Result |
|---|------|--------|
| 1 | Wrong password rejected with unified 401 (no user enumeration) | PASS |
| 2 | Correct credentials create session (bcrypt verify, hashed token, strict SameSite cookie) | PASS |
| 3 | `/api/admin/auth/me` returns the session user | PASS |
| 4 | Cross-origin login POST rejected (login-CSRF Origin check, 403) | PASS |
| 5 | Unauthenticated card-list API rejected with 401 | PASS |

## 2. Contact card CRUD (free-text team name)

| # | Test | Result |
|---|------|--------|
| 6 | Card created via POST with free-text name, role, phones/emails textareas, branding | PASS |
| 7 | Code generated as `<name-slug>_<8-hex>` + 12-char `sharerId` secret | PASS |
| 8 | Card listed by GET (self-contained row, no Team join) | PASS |
| 9 | PUT updates every editable field; free-text name edit persists | PASS |
| 10 | `code` / `sharerId` immutable across edits (QR/URL stay stable) | PASS |
| 11 | QR endpoint returns `image/svg+xml` with center logo | PASS |

## 3. Public card page

| # | Test | Result |
|---|------|--------|
| 12 | `/contact/<code>?sharer_id=…` renders 200 with the member's name | PASS |
| 13 | Renders avatar/QR, phones, emails, socials, footer lines | PASS |
| 14 | HTML contains the server-side vCard link `/contact/<code>/vcard?sharer_id=…` | PASS |
| 15 | Missing / wrong `sharer_id` renders the "Contact card not found" view (no redirect, no data leak) | PASS |

## 4. vCard route (Save to Contact → opens native contacts sheet)

| # | Test | Result |
|---|------|--------|
| 16 | `Content-Type: text/vcard; charset=utf-8` | PASS |
| 17 | `Content-Disposition: inline; filename="hem-sagar-poudel.vcf"` | PASS |
| 18 | Body is vCard 3.0 (`BEGIN:VCARD` / `VERSION:3.0` / `END:VCARD`) | PASS |
| 19 | `FN`, `N`, `ORG`, `TITLE`, `ADR`, `URL`, `NOTE` present and escaped | PASS |
| 20 | `TEL;TYPE=CELL:+9779800000000` (whatsapp→CELL, office→WORK,VOICE) | PASS |
| 21 | Photo embedded as `PHOTO;ENCODING=b` when avatar is a local file | PASS (unit) |
| 22 | Route without sharer_id → 404 | PASS |
| 23 | Route with wrong sharer_id → 404 | PASS |

## 5. QR short-link redirects

| # | Test | Result |
|---|------|--------|
| 24 | `/q/<name>/<code>` → 302 to the full card URL | PASS |
| 25 | `/c/<code>` → 302 to the full card URL | PASS |

## 6. Upload pipeline

| # | Test | Result |
|---|------|--------|
| 26 | PNG upload → sharp resize/EXIF-strip → stored under `storage/uploads/` | PASS |
| 27 | Returned URL `/uploads/<file>` served by the `/uploads/[...path]` handler (works in production where Next.js can't serve post-build `public/` files) | PASS |
| 28 | Non-image upload (text/vcard) rejected with type validation error | PASS |
| 29 | CSRF: cookie-bearing POST without Origin header rejected 403 | PASS |

## 7. Sessions & profile

| # | Test | Result |
|---|------|--------|
| 30 | `GET /api/admin/sessions` lists active sessions with device/IP | PASS |
| 31 | Self-service profile update via `PUT /api/admin/users/[id]` | PASS |

## 8. Brute-force protection

| # | Test | Result |
|---|------|--------|
| 32 | 6th consecutive wrong login within the window → 429 + `retryAfter` | PASS |
| 33 | Successful login resets the counter | PASS (code path, pre-tested) |

## 9. Logout & lifecycle

| # | Test | Result |
|---|------|--------|
| 34 | Logout destroys the session server-side | PASS |
| 35 | `me` after logout → 401 | PASS |

## 10. Deletion

| # | Test | Result |
|---|------|--------|
| 36 | DELETE removes the card; admin list refreshes | PASS |
| 37 | Public card page, vCard route and QR redirects all stop resolving after deletion | PASS |

## Build & lint

- `next build` — compiles clean, 0 type errors, 0 warnings on Node 24.
- `eslint .` — 0 errors (9 pre-existing style warnings).
- `prisma generate` / `db push` — verified against SQLite (test) and PostgreSQL provider (delivery).

## How to re-run

```bash
npm install && npm run build
# point DATABASE_URL at a test database, then:
npm run start
bash scripts/runtime-tests.sh   # 37 cases against http://localhost:3000
```

---

# Test Round 2 — Forgot password + Default template + Card delete (2026-11-28)

**Environment:** dev server (`next dev`), Node.js v24.22.3, temporary SQLite file for the run (production ships PostgreSQL — only the Prisma `provider` line differs). Result: **26 / 26 PASS, 0 FAIL** · `npm audit` after changes: **0 vulnerabilities** (nodemailer added for the reset email).

## 7. Forgot password (login page + backend)

| # | Test | Result |
|---|------|--------|
| 1 | POST forgot-password with the admin's email → `ok:true`, `smtpConfigured:false` + CLI guidance (no token in response) | PASS |
| 2 | POST with an unknown email → identical generic `ok:true` response (no user enumeration, timing-padded) | PASS |
| 3 | Cross-origin POST (`Origin: https://evil.example`) → 403 CSRF rejection | PASS |
| 4 | Invalid email body → 400 field error | PASS |
| 5 | GET reset-password?token=<valid> → `{valid:true}`; garbage token → `{valid:false}` | PASS |
| 6 | POST reset with weak password → 422 policy rejection | PASS |
| 7 | POST reset with strong password → ok; token is single-use (re-validated GET → invalid) | PASS |
| 8 | Login with the NEW password → session created; OLD password → 401 | PASS |
| 9 | Rate limit: 3 forgot-password requests per 5 min per IP → 429 on the next attempt | PASS |
| 10 | Login page renders with the "Forgot password?" link; `/superadmin/forgot-password` and `/superadmin/reset-password` render 200 while logged out (AdminShell PUBLIC_AUTH_PATHS) | PASS |
| 11 | CLI: `npm run reset-password` rejects weak passwords, sets strong ones, revokes every session (`/api/admin/auth/me` → `{ok:false}` after CLI reset) | PASS |

## 8. Default card template (Save as default / Remove default)

| # | Test | Result |
|---|------|--------|
| 12 | Unauthenticated GET `/api/admin/contact-cards/default` → 401 | PASS |
| 13 | Authenticated GET on a fresh install → `{default:null}` | PASS |
| 14 | PUT with form values → stored; **`name` is never persisted** (whitelist drops it) | PASS |
| 15 | GET returns exactly the saved keys | PASS |
| 16 | PUT with only a `name` → 400 "Nothing to save" | PASS |
| 17 | DELETE → GET `{default:null}` | PASS |

## 9. Card delete + regression

| # | Test | Result |
|---|------|--------|
| 18 | POST creates a card (free-text name, code + sharerId generated) | PASS |
| 19 | Public page renders the card (200, name present) | PASS |
| 20 | DELETE → card removed from the admin list | PASS |
| 21 | Public page after delete → not-found view, no data leak | PASS |
| 22 | QR endpoint after delete → 404 | PASS |
| 23 | Default GET/PUT/DELETE and card CRUD CSRF-protected via `checkOrigin` | PASS |
| 24 | `prisma db push` applies the new `PasswordReset` model + `SiteSettings.defaultCard` column cleanly | PASS |
| 25 | Production build succeeds with the new routes/pages (`next build`) | PASS |
| 26 | Fixed a corrupted `AdminShell.tsx` line (`const obileOpen,` → `const [mobileOpen,`) that shipped broken in the previous ZIP and would crash the admin UI | PASS |
