-- ============================================================================
--  One-time data migration: legacy Team-backed cards → self-contained cards
-- ----------------------------------------------------------------------------
--  Run this BEFORE `prisma db push` (or `npm run db:push`):
--
--    psql "$DATABASE_URL" -f scripts/migrate-contact-cards.sql
--
--  It copies each Team member's data onto their ContactCard rows so no card
--  content is lost when the Team/TeamPortfolio tables are dropped.
--  Safe to re-run (idempotent): it only fills columns that are still empty.
-- ============================================================================

UPDATE "ContactCard" AS cc
SET
  "name"           = t."name",
  "role"           = COALESCE(t."role", ''),
  "avatar"         = t."image",
  "bio"            = COALESCE(t."bio", ''),
  "phones"         = t."phones",
  "emails"         = t."emails",
  "officeAddress"  = t."officeAddress",
  "websiteUrl"     = t."websiteUrl",
  "socialLinks"    = t."socialLinks",
  "organization"   = t."organization",
  "cardLogoUrl"    = t."cardLogoUrl",
  "qrCenterIconUrl"= t."qrCenterIconUrl",
  "cardBrandColor" = t."cardBrandColor",
  "footerTextLine1"= t."footerTextLine1",
  "footerTextLine2"= t."footerTextLine2",
  "updatedAt"      = NOW()
FROM "Team" AS t
WHERE cc."teamId" = t."id"
  AND (cc."name" IS NULL OR cc."name" = '');
