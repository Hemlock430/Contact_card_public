# Reduction & Rework Changelog

What was removed, changed, and kept when the V-Chitra agency platform was reduced to the Contact Card feature (and what changed in this pass vs. the original codebase).

## 1. Deleted entirely

### Public site (all routes, pages and their APIs)
- Home, About, Projects (+ details, likes, comments), Blog (+ posts, likes, comments), Services, Careers (+ applications, CV downloads), Contact form + phone validation, Awards, Partners, Group Units, Affiliations, Testimonials, team roster pages, SEO pages, section visibility, footers/headers/menus, all animation components (GSAP, Lenis, SplitType, Ukiyo, three.js, custom cursor).
- All public APIs: `/api/public/*`, `/api/projects/*`, `/api/blog`, `/api/contact`, `/api/cv`, `/api/chat`, `/api/ai`, `/api/analytics`, `/api/testimonials`, `/api/social-links`, `/api/public-settings`, `/api/admin/ai|gemini|claude`, `/api/admin/messages|notifications|comments|chat-messages|careers|blog|projects|services|partners|affiliations|awards|group-units|process-steps|team-portfolio|teams|media|site-stats|site-branding|appearance|settings|smtp-test|numverify-test|cv-downloads`.
- Admin pages: dashboard, analytics, media library, key metrics, blog, projects, services, teams, partners, testimonials, group units, awards, affiliations, how-we-work, careers, notifications, messages, comments, AI chat log, global settings, section visibility, SEO, footer, security page, users list, forgot-password, reset-password.

### Database models (30 of 35 removed)
`PasswordReset, Project, BlogPost, BlogLike, ProjectLike, Service, Skill, ContactMessage, MediaAsset, MediaFolder, AnalyticsEvent, Notification, AuditLog, BlogComment, ProjectComment, Award, SiteStat, ProcessStep, SocialLink, CvDownload, AdminAppearance, ChatMessage, Team, TeamPortfolio, Testimonial, Career, CareerApplication, Partner, GroupUnit, Affiliation` — kept: `AdminUser, Session, RateLimitEntry, ContactCard, SiteSettings`.

### Dependencies removed
`@anthropic-ai/sdk`, `@google/genai`, `@fortawesome/*` (4 pkgs), `@tiptap/*` (15 pkgs incl. `@tiptap/pm` → **removes `prosemirror-view`**), `nodemailer` + `@types/nodemailer` (**removes all 11 nodemailer CVE entries**), `recharts`, `gsap`, `lenis`, `three` + `@types/three`, `split-type`, `ukiyojs`, `exifr`, `sanitize-html` + `@types/sanitize-html`, plus their transitive baggage. `bun.lock` deleted (npm is the single package manager — the GitHub scan that produced the original vulnerability report was resolving `bun.lock`).

### Other removals
`examples/`, `mini-services/`, `.zscripts/`, `tests/`, `proxy.ts`, `Caddyfile`, `start-dev.sh`, `db/custom.db`, `scripts/seed-v-chitra.ts` + `prune-analytics.ts` + `package-zip.sh`, `public/css`, `public/fonts`, `public/video`, all unused `public/img/*` (kept only `img/logo/v-chitra-logo.png`, `img/team/*`, `uploads/*` used by existing cards), legacy type declarations, `styles/template.css`, `styles/menu-open.css`.

## 2. Changed

1. **Team name is now free text** — the "Select Team Member" dropdown is gone. `ContactCard` carries `name`, `role`, `avatar` and all content itself (no `teamId` relation). One-time migration script provided (`scripts/migrate-contact-cards.sql`).
2. **No dashboard** — `/superadmin` redirects to `/superadmin/contact-cards`; login lands there directly. Sidebar has exactly two items (Contact Cards, My Profile).
3. **Save to Contact opens the native contacts sheet** — was a client-side Blob download (just dropped a file into Downloads on most phones); now a real URL `/contact/<code>/vcard?sharer_id=…` serving vCard 3.0 with `Content-Type: text/vcard` and inline disposition, embedding the team photo when local.
4. **Team photo on the public card** — the avatar is rendered as a round photo above the name (previously the QR box replaced it); the QR now sits below the bio.
5. **QR codes** — still generated on demand from `code + sharerId`, so they always match the current public URL; admin thumbnails refresh after each save.
6. **Admin theme** — DB-driven AdminAppearance theming removed; static design tokens only.
7. **Uploads** — media library (DB-backed MediaAsset/MediaFolder) replaced by a single upload endpoint + `UploadField` (URL input or file upload). Files go to `storage/uploads/` and are served by `/uploads/[...path]` because Next.js only serves `public/` files that existed at build time — this also fixes a latent production bug in the original code.
8. **Auth hardening** — login now also validates Origin (login-CSRF defense); everything else (bcrypt, hashed sessions, strict SameSite, lockout, optional 2FA) preserved.
9. **Node 24** — `engines: node >=24`, `@types/node ^24`; lockfile regenerated with npm 11.
10. **Zod upgraded to v4** (≥4.6.6 per advisory) with schema/hook typing updated; `deepmerge-ts` overridden to ≥8.0.0 (verified against Prisma CLI); `effect` overridden ≥3.22.1; `next` upgraded 16.2.3 → **16.4.6** (clears the critical Next.js advisory cluster found in the new audit); `sharp` → **0.35.5**.

## 3. Kept (contact-card dependency chain)

- Public card page + `ContactCardClient` (design preserved), QR lib (`contact-card-qr.ts`, 4-tier logo fallback), short-link redirects `/c/*`, `/q/*`.
- Auth: login/logout/me/verify-2fa/lockout, 2FA setup/verify/disable, sessions API, users `[id]` self-service update, profile page.
- Admin UI kit (`ui.tsx`, `AdminActionControls.tsx`, `ConfirmDialog.tsx`, `PasswordInput.tsx`), password policy, rate limiting, CSRF, client-IP trust logic, DB helper + schema-sync error reporting.
- Branding: per-card logo / QR center icon / brand color / footer lines, global `SiteSettings` (siteName + studioLogoUrl only).
