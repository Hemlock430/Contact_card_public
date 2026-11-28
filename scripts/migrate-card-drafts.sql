-- ============================================================================
--  One-time schema migration: add the draft flag to ContactCard
-- ----------------------------------------------------------------------------
--  Only needed for EXISTING PostgreSQL installs that upgrade in place —
--  fresh installs get the column automatically from prisma/schema.prisma.
--
--  Run with:
--    psql "$DATABASE_URL" -f scripts/migrate-card-drafts.sql
--
--  Or simply:  npx prisma db push   (applies schema.prisma to the database)
--
--  Safe to re-run (idempotent): IF NOT EXISTS guards the ADD COLUMN.
-- ============================================================================

ALTER TABLE "ContactCard" ADD COLUMN IF NOT EXISTS "isDraft" BOOLEAN NOT NULL DEFAULT false;
