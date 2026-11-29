# Contact Card Studio

A minimal, password-protected digital contact-card system built on **Next.js 16 + Node.js 22+ + Prisma + MySQL/MariaDB**.

Two sides only:

- **Public card** — `/contact/<code>?sharer_id=<secret>` renders a single team member's contact card (photo, phones, emails, office, website, socials — no QR code on the card). The **Save to Contact** button opens the phone's native "add to contacts" sheet by navigating to the server-side vCard route `/contact/<code>/vcard?sharer_id=<secret>`.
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

Log in at `http://localhost:3000/superadmin/login` with the seeded credentials. `.env.example` ships with `DEFAULT_ADMIN_EMAIL="vchitrawbs@gmail.com"` — set `DEFAULT_ADMIN_PASSWORD` to a strong value before `npm run setup`. To change the login email on an EXISTING install (re-seeding would not rename the row), run:

```bash
npm run set-admin-email -- vchitrawbs@gmail.com
```

### `.env` variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | MySQL/MariaDB connection string: `mysql://USER:PASSWORD@HOST:3306/DBNAME?connection_limit=5` (URL-encode special characters in the password) |
| `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD` | seed only | Admin account created by `npm run seed` (pre-set to `vchitrawbs@gmail.com`; placeholders/weak passwords are rejected). Change the email later with `npm run set-admin-email` |
| `NEXTAUTH_SECRET` | yes | Signs the 2FA half-login tokens (`openssl rand -base64 32`) |
| `NEXT_PUBLIC_SITE_URL` | yes | Public URL — QR codes and share links are built from it. Must match the real domain. |
| `TRUST_PROXY` | prod | `"true"` behind nginx/Cloudflare/Vercel so per-IP rate limiting works |
| `TRUSTED_ORIGINS` | optional | Extra CSRF-allowed origins (comma separated) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | optional | Enables the **emailed** forgot-password flow. `.env.example` is pre-filled for Gmail (`vchitrawbs@gmail.com`) — enable 2-Step Verification, create a 16-char **App Password** and put it in `SMTP_PASS`. Without SMTP, recover access with `npm run reset-password` |

`.env` is git-ignored; `.env.example` is the committed template. No real credentials are stored in this repository.

## 3. Database

- Schema: `prisma/schema.prisma` — **6 models only**: `AdminUser`, `Session`, `RateLimitEntry`, `PasswordReset`, `ContactCard`, `SiteSettings`.
- The schema ships with the **MySQL/MariaDB provider** (matches Hostinger shared hosting). Free-form content columns use `@db.Text` (LONGTEXT) so nothing is truncated by MySQL's VARCHAR(191) default; all rate limiting runs through the ORM — there is no dialect-specific raw SQL left in the codebase.

```bash
npm run db:push      # apply schema (Prisma db push workflow)
npm run seed         # create the admin account
```

### Applying the schema on a fresh Hostinger MySQL database

Either let Prisma do it, or run the non-destructive SQL script (it only uses `CREATE TABLE IF NOT EXISTS` and never touches existing rows):

```bash
npm run db:deploy   # applies prisma/migrations (same as `prisma migrate deploy`)
# — or —
mysql -h DATABASE_HOST_HERE -u DATABASE_USER_HERE -p DATABASE_NAME_HERE < scripts/migrate-mysql.sql
```

### Legacy PostgreSQL installs

`scripts/migrate-contact-cards.sql` and `scripts/migrate-card-drafts.sql` are **PostgreSQL-only** leftovers for the pre-MySQL installs — keep them only if you still run the old PostgreSQL database. A MySQL/MariaDB database is created entirely by `prisma db push` / `scripts/migrate-mysql.sql`; there is no automatic PostgreSQL → MySQL data migration (see §8 for the manual export/import route).

### Upgrading from the old V-Chitra install (data migration, PostgreSQL only)

Cards used to point at a `Team` table; they are now self-contained. **Run this once, before `prisma db push`, on the legacy PostgreSQL database:**

```bash
psql "$DATABASE_URL" -f scripts/migrate-contact-cards.sql
npm run db:push
```

The script copies each team member's name/photo/phones/emails/branding onto their existing cards, so nothing is lost when the legacy tables are dropped. It is idempotent.

### Upgrading an install that already has ContactCards (drafts migration, PostgreSQL only)

The `isDraft` column on `ContactCard` is new. Fresh MySQL installs get it from `prisma db push` / `scripts/migrate-mysql.sql` automatically. The PostgreSQL upgrade path:

```bash
npm run db:deploy   # applies prisma/migrations (same as `prisma migrate deploy`)
# or, on locked-down PostgreSQL databases:
psql "$DATABASE_URL" -f scripts/migrate-card-drafts.sql
```

Every existing card becomes a published card (`isDraft` defaults to `false`) — nothing changes for them.

## 4. Routes

| Route | Purpose |
| --- | --- |
| `/contact/[code]?sharer_id=…` | Public contact card (noindex, two-secret gated) |
| `/contact/[code]/vcard?sharer_id=…` | vCard 3.0 download — opens the native save-contact sheet on iOS/Android |
| `/q/<name>/<code>` · `/c/<code>` | Short QR redirects (302 → full card URL) |
| `/superadmin/login` | Login (with "Forgot password?" link) |
| `/superadmin/forgot-password` | Request a password-reset email (rate-limited, no user enumeration) |
| `/superadmin/reset-password?token=…` | Set a new password from the emailed link (single-use, 15 min) |
| `/superadmin/contact-cards` | Card management (post-login landing page) — includes the **Drafts** panel |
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
- SVG uploads (≤2 MB): checked by `lib/svg-validate.ts` — a file with scripts, `foreignObject`, animation, `on*` handlers, `javascript:` links or links to outside files/URLs is **rejected**, not repaired. SVGs are served with a locked-down CSP (`sandbox`, no scripts), and are converted to PNG before going into a QR code or a vCard photo.
- Security headers (CSP, HSTS, nosniff, frame-deny, referrer policy) set in `next.config.ts`.
- `npm audit`: **0 vulnerabilities** at release time (Node 24, npm 11).

## 6. How the "Save to Contact" works

The button is a plain link to the server-rendered vCard:

1. iOS Safari renders a contact preview sheet with *Create New Contact / Add to Existing*.
2. Android Chrome downloads the `.vcf` and offers *Open with Contacts*.
3. Desktops offer to import into the local address book.

The vCard embeds the team photo when it's stored locally and includes name, role, organization, phones (typed), emails, office address, website, socials and bio. It is regenerated on every request, so edits appear immediately.

## 7. QR codes

Generated server-side per request from `code + sharerId` (never stored), so a card's QR always matches its current URL. Download the SVG from the admin cards page for printing; it embeds the logo as a circular center icon with error-correction level M. The public card page itself does **not** display a QR code (removed on request) — the QR is for print material only.

## 7a. Images library

`/superadmin/images` is a flat, shared pool of images (the restored media library, renamed): one pool of files in `storage/uploads/`, no folders and no database rows. JPEG and PNG only, 8 MB max. Images are linked by URL, so many cards can reference the same file without copies; deleting an image here really deletes the file from the server (cards still pointing at it will show a broken image). The page has three view modes — **Grid** (large cards with name/size/date), **Thumbnail** (small square tiles, actions on hover) and **List** (one row per image) — switched in the header, and the choice is remembered per browser. The card editor's **Add image** button opens the same library as a picker.

## 7b. Card drafts

Every card is either **published** or a **draft**. "Save draft" in the card editor stores a work-in-progress copy that needs no name yet and is invisible to the public: the card page, the vCard route and the `/c` + `/q` QR redirects all treat drafts as not found. Drafts live in the same `ContactCard` table (`isDraft = true`) and surface in the **Drafts** panel on the Contact Cards page — resume, publish or delete them from there. Publishing (editor button or panel button) requires the team member name and goes live immediately; the card keeps its `code`/`sharerId`, so an already-shared URL starts working the moment a draft is published.

## 8. Deployment

```bash
npm ci            # reproducible install (package-lock.json)
npm run build     # production build
npm run start     # serves on $PORT (default 3000)
```

- Put a reverse proxy (nginx/Caddy/Cloudflare) in front for TLS; set `TRUST_PROXY=true` and `NEXT_PUBLIC_SITE_URL=https://your-domain`.
- `storage/uploads/` must persist between deploys (it holds runtime-uploaded photos/logos).
- Migrations use `prisma db push` (no migration history is kept).

### 8a. Hostinger (shared "Unlimited" Node.js hosting) — step by step

The app needs exactly one Node process plus the Hostinger MySQL database — no Docker, no root, no VPS, no local PostgreSQL.

1. **Create the MySQL database** — hPanel → *Databases → MySQL Databases*. Note the database name, user and password hPanel assigns (they usually look like `u123456789_contactcards` / `u123456789_admin`), and the host shown under *Remote MySQL* (e.g. `srv1234.hstgr.io`).
2. **Create the tables** — hPanel → *Databases → phpMyAdmin* → pick the database → **Import** tab → upload `scripts/migrate-mysql.sql`. (Alternative from your machine: `mysql -h <host> -u <user> -p <dbname> < scripts/migrate-mysql.sql`.) The script is non-destructive — re-running it can never delete data.
3. **Set the environment variables** in hPanel (Node.js app → *Environment variables*) or in `.env` next to the project:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `mysql://DATABASE_USER:DATABASE_PASSWORD@DATABASE_HOST:3306/DATABASE_NAME?connection_limit=5` — URL-encode special characters in the password (`@`→`%40`, `#`→`%23`, space→`%20`) |
   | `NEXT_PUBLIC_SITE_URL` | `https://your-domain.com` (no trailing slash — set BEFORE `npm run build`) |
   | `NEXTAUTH_SECRET` | output of `openssl rand -base64 32` |
   | `DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD` | only needed by `npm run seed` |
   | `TRUST_PROXY` | `true` on Hostinger (requests arrive via their proxy) |
   | `SMTP_*` (optional) | Gmail App Password — see `.env.example` |

4. **Install + build** in hPanel's Node.js app (or SSH, which Hostinger provides): `npm ci && npm run build`.
5. **Create the admin account** — run once: `npm run seed` (or later change the email with `npm run set-admin-email -- <new-email>`). Skip if the database already has an `AdminUser` row — the app never deletes accounts.
6. **Start** — hPanel Node.js app start command: `npm run start` (it honours the `$PORT` hPanel injects).
7. **Verify** — open `https://your-domain.com/superadmin/login`. If the form answers “The database is temporarily unavailable”, check the app log: it prints the failure class (`code=P1001` server unreachable / `code=P1010` wrong credentials / `code=P2021` tables missing) — see `lib/db.ts`.

Connection pooling: the Prisma client is a process-wide singleton (`lib/db.ts`), so the MySQL pool is reused across requests — no per-request connections. `?connection_limit=5` keeps the pool within shared-hosting limits.

**Moving existing data from the old PostgreSQL install (optional, manual):** export with `pg_dump --data-only -t "AdminUser" -t "ContactCard" -t "SiteSettings" ...` and import the rows through phpMyAdmin, or simply re-seed on Hostinger and re-enter cards — the schema is fresh, no destructive step is involved either way. If your current database still runs on `127.0.0.1:5432` (PostgreSQL), that server is simply not reachable from Hostinger — that is exactly why the login returned “Internal server error” (`code=P1001` in the log).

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
