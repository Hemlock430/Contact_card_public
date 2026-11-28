# Contact Card Studio

A minimal, password-protected digital contact-card system built on **Next.js 16 + Node.js 22 + Prisma + MySQL/MariaDB**.

Two sides only:

- **Public card** — `/contact/<code>?sharer_id=<secret>` renders a single team member's contact card (photo, phones, emails, office, website, socials, QR code). The **Save to Contact** button opens the phone's native "add to contacts" sheet by navigating to the server-side vCard route `/contact/<code>/vcard?sharer_id=<secret>`.
- **Admin** — `/superadmin/login` (with a **Forgot password?** link) → lands directly on `/superadmin/contact-cards` (no dashboard). Create/edit/delete cards, save card content as a reusable **default template**, copy short URLs, download print-ready QR SVGs. The profile page covers name/email/photo, password changes and locking the account; 2FA and session management are API-only (see §4).

> This project is a heavily reduced fork of the V-Chitra agency platform: every dashboard, blog, project, career, media-library, analytics and AI feature was **removed** — not hidden. See `CHANGELOG-REDUCTION.md` for the full kept/deleted lists.

---

## 1. Requirements

| Tool | Version |
| --- | --- |
| Node.js | **22+** (declared in `package.json#engines`) |
| npm | 11+ |
| MySQL / MariaDB | MySQL 8+ or MariaDB 10.5+ |

## 2. Quick start

```bash
npm install          # installs deps + runs prisma generate
cp .env.example .env # then edit .env (see below)
npm run setup        # prisma db push + generate + seed admin
npm run dev          # http://localhost:3000
```

Log in at `http://localhost:3000/superadmin/login` with the seeded credentials.

### `.env` variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | MySQL/MariaDB connection string (`mysql://user:pass@host:3306/db`) |
| `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD` | seed only | Admin account created by `npm run seed` (placeholders/weak passwords are rejected) |
| `NEXTAUTH_SECRET` | yes | Signs the 2FA half-login tokens (`openssl rand -base64 32`) |
| `NEXT_PUBLIC_SITE_URL` | yes | Public URL — QR codes and share links are built from it. Must match the real domain. |
| `TRUST_PROXY` | prod | `"true"` behind nginx/Cloudflare/Vercel so per-IP rate limiting works |
| `TRUSTED_ORIGINS` | optional | Extra CSRF-allowed origins (comma separated) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | optional | Enables the **emailed** forgot-password flow (Gmail App Password works). Without SMTP, recover access with `npm run reset-password` |

`.env` is git-ignored; `.env.example` is the committed template. No real credentials are stored in this repository.

## 3. Database

- Schema: `prisma/schema.prisma` — **6 models only**: `AdminUser`, `Session`, `RateLimitEntry`, `PasswordReset`, `ContactCard`, `SiteSettings`.
- The schema uses the **MySQL** provider (works with MariaDB). Create tables with `npm run db:deploy` (applies `prisma/migrations`).

```bash
npm run db:push      # apply schema (Prisma db push workflow)
npm run seed         # create the admin account
```

### Upgrading from the old V-Chitra install (data migration)

Cards used to point at a `Team` table; they are now self-contained. **Run this once, before `prisma db push`:**

```bash
psql "$DATABASE_URL" -f scripts/migrate-contact-cards.sql
npm run db:push
```

The script copies each team member's name/photo/phones/emails/branding onto their existing cards, so nothing is lost when the legacy tables are dropped. It is idempotent.

## 4. Routes

| Route | Purpose |
| --- | --- |
| `/contact/[code]?sharer_id=…` | Public contact card (noindex, two-secret gated) |
| `/contact/[code]/vcard?sharer_id=…` | vCard 3.0 download — opens the native save-contact sheet on iOS/Android |
| `/q/<name>/<code>` · `/c/<code>` | Short QR redirects (302 → full card URL) |
| `/superadmin/login` | Login (with "Forgot password?" link) |
| `/superadmin/forgot-password` | Request a password-reset email (rate-limited, no user enumeration) |
| `/superadmin/reset-password?token=…` | Set a new password from the emailed link (single-use, 15 min) |
| `/superadmin/contact-cards` | Card management (post-login landing page) |
| `/superadmin/profile` | Change name/email/photo, change password (signs out every device), lock account |
| `/superadmin` | Redirects to the cards page (no dashboard exists) |
| `/uploads/<file>` | Serves runtime-uploaded images (`storage/uploads/`, with legacy `public/uploads/` fallback) |
| `/api/admin/*` | Auth, 2FA, cards CRUD, QR, upload, sessions — all session+CSRF protected |
| `/api/admin/2fa/setup` · `verify` · `disable` | TOTP 2FA endpoints (no admin UI — API clients only) |
| `/api/admin/sessions` | `GET` lists / `DELETE` revokes sessions (no admin UI — API clients only) |

## 5. Security model

- **bcrypt** password hashing (cost 12); unified 401 for unknown user / wrong password (no user enumeration).
- **Sessions**: random 32-byte tokens, SHA-256 hashed at rest, `httpOnly` + `SameSite=strict` + `secure` in production, 7-day expiry, device/IP recorded, listable and revocable through `GET` / `DELETE /api/admin/sessions`.
- **CSRF**: every state-changing request (including login and the 2FA step) validates the Origin/Referer against trusted origins.
- **Brute force**: persistent per-IP rate limiting on login (5 attempts / minute, 429 + retry countdown). The 6-digit 2FA code has its own limit (5 attempts / minute) that a successful password login does not reset.
- **Two secrets per card**: the path `code` AND the `?sharer_id=` value must both match; without either, the page and the vCard route return 404 and reveal nothing. The short QR redirects accept an 8-hex-character code only.
- **Optional TOTP 2FA** (Google Authenticator-compatible) with one-time backup codes — API-only (`/api/admin/2fa/*`), there is no admin UI for it.
- **Forgot password**: email-only recovery link — token stored as a bcrypt hash, single-use, 15-minute expiry, generic response for unknown emails (timing-padded), reset revokes ALL sessions. No SMTP? Use the CLI: `npm run reset-password -- <email> <new-password>`.
- **Default card template**: "Save as default" stores the editor content (never the member name) server-side; "New Contact Card" prefills from it; "Remove default" clears it.
- Uploads: extension + magic-byte validation via sharp, resized to ≤1200px, EXIF/GPS stripped, stored outside `public/` and served by a traversal-safe route handler.
- Security headers (CSP, HSTS, nosniff, frame-deny, referrer policy) set in `next.config.ts`.
- `npm audit`: **0 vulnerabilities** at release time (Node 24, npm 11).

## 6. How the "Save to Contact" works

The button is a plain link to the server-rendered vCard:

1. iOS Safari renders a contact preview sheet with *Create New Contact / Add to Existing*.
2. Android Chrome downloads the `.vcf` and offers *Open with Contacts*.
3. Desktops offer to import into the local address book.

The vCard embeds the team photo when it's stored locally and includes name, role, organization, phones (typed), emails, office address, website, socials and bio. It is regenerated on every request, so edits appear immediately.

## 7. QR codes

Generated server-side per request from `code + sharerId` (never stored), so a card's QR always matches its current URL. Download the SVG from the admin cards page for printing; it embeds the logo as a circular center icon with error-correction level M.

## 8. Deployment

```bash
npm ci            # reproducible install (package-lock.json)
npm run build     # production build
npm run start     # serves on $PORT (default 3000)
```

- Put a reverse proxy (nginx/Caddy/Cloudflare) in front for TLS; set `TRUST_PROXY=true` and `NEXT_PUBLIC_SITE_URL=https://your-domain`.
- `storage/uploads/` must persist between deploys (it holds runtime-uploaded photos/logos).
- Migrations use `prisma db push` (no migration history is kept).

## 9. Scripts

| Script | Action |
| --- | --- |
| `npm run dev` | Dev server on :3000 |
| `npm run build` / `npm run start` | Production build / serve |
| `npm run setup` | db push + generate + seed |
| `npm run db:push` / `db:generate` | Schema sync / client generate |
| `npm run seed` | Create admin (requires `.env` credentials) |
| `npm run reset-password` | CLI recovery: `npm run reset-password -- <email> <new-password>` (revokes all sessions) |
| `npm run lint` / `format` | ESLint / Prettier |
