-- ============================================================================
--  Contact Card Studio — MySQL / MariaDB schema (Hostinger)
-- ----------------------------------------------------------------------------
--  NON-DESTRUCTIVE: every statement is CREATE TABLE IF NOT EXISTS. It never
--  drops, truncates or alters existing tables — safe to re-run at any time.
--  No data is touched; existing admin accounts are preserved.
--
--  Run it ONCE on a fresh Hostinger MySQL/MariaDB database:
--
--    mysql -h DB_HOST -u DB_USER -p DB_NAME < scripts/migrate-mysql.sql
--
--  Preferred alternative (does the same thing from prisma/schema.prisma):
--
--    npx prisma db push
--
--  The DDL mirrors what `prisma db push` generates (same table names, same
--  index names), so the ORM and this script never fight over the schema.
--
--  Type mapping used everywhere:
--    id / tokens / hashes  → VARCHAR(191) (cuid(25), bcrypt(60) all fit)
--    free-form content     → LONGTEXT (URLs, JSON arrays, user agents)
--    booleans              → BOOLEAN (= TINYINT(1))
--    timestamps            → DATETIME(3)
--  Tables use utf8mb4/unicode_ci so names with non-latin characters store
--  correctly. VARCHAR(191) keeps unique indexes under MySQL's 767-byte cap.
-- ============================================================================

-- ── Auth ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS `AdminUser` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL DEFAULT 'ADMIN',
    `active` BOOLEAN NOT NULL DEFAULT true,
    `mustChangePassword` BOOLEAN NOT NULL DEFAULT true,
    `profileImage` LONGTEXT NULL,
    `twoFactorSecret` VARCHAR(191) NULL,
    `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false,
    `twoFactorBackupCodes` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `AdminUser.email_key` (`email`),
    INDEX `AdminUser.role_active_idx` (`role`, `active`),
    INDEX `AdminUser.createdAt_idx` (`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `Session` (
    `id` VARCHAR(191) NOT NULL,
    `adminUserId` VARCHAR(191) NOT NULL,
    `token` VARCHAR(191) NOT NULL,
    `browser` VARCHAR(191) NOT NULL,
    `device` VARCHAR(191) NOT NULL,
    `os` VARCHAR(191) NOT NULL,
    `ipAddress` VARCHAR(191) NULL,
    `loginAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastActiveAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Session.token_key` (`token`),
    INDEX `Session.adminUserId_idx` (`adminUserId`),
    INDEX `Session.expiresAt_idx` (`expiresAt`),
    INDEX `Session.lastActiveAt_idx` (`lastActiveAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `Session.adminUserId_fkey`
      FOREIGN KEY (`adminUserId`) REFERENCES `AdminUser` (`id`)
      ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Persistent brute-force lockout counters (survive restarts).
CREATE TABLE IF NOT EXISTS `RateLimitEntry` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(191) NOT NULL,
    `count` INTEGER NOT NULL DEFAULT 1,
    `windowStart` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `RateLimitEntry.key_key` (`key`),
    INDEX `RateLimitEntry.windowStart_idx` (`windowStart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── Contact Card ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS `ContactCard` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `isDraft` BOOLEAN NOT NULL DEFAULT false,
    `role` VARCHAR(191) NOT NULL DEFAULT '',
    `code` VARCHAR(191) NOT NULL,
    `sharerId` VARCHAR(191) NOT NULL,
    `avatar` LONGTEXT NULL,
    `bio` LONGTEXT NOT NULL,
    `phones` LONGTEXT NOT NULL,
    `emails` LONGTEXT NOT NULL,
    `officeAddress` LONGTEXT NULL,
    `websiteUrl` LONGTEXT NULL,
    `socialLinks` LONGTEXT NOT NULL,
    `organization` LONGTEXT NULL,
    `organizationUrl` LONGTEXT NULL,
    `affiliations` LONGTEXT NULL,
    `cardLogoUrl` LONGTEXT NULL,
    `qrCenterIconUrl` LONGTEXT NULL,
    `qrStyle` LONGTEXT NULL,
    `sectionTitles` LONGTEXT NULL,
    `cardBrandColor` VARCHAR(191) NULL,
    `footerTextLine1` LONGTEXT NULL,
    `footerTextLine2` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ContactCard.code_key` (`code`),
    UNIQUE INDEX `ContactCard.sharerId_key` (`sharerId`),
    INDEX `ContactCard.name_idx` (`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── Forgot-password (single-use, hashed reset tokens) ──────────────────────

CREATE TABLE IF NOT EXISTS `PasswordReset` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `ipAddress` VARCHAR(191) NULL,
    `userAgent` LONGTEXT NULL,

    INDEX `PasswordReset.email_idx` (`email`),
    INDEX `PasswordReset.expiresAt_idx` (`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ── Global site settings (single row, id = 'default') ──────────────────────

CREATE TABLE IF NOT EXISTS `SiteSettings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `siteName` VARCHAR(191) NOT NULL DEFAULT 'V-Chitra',
    `studioLogoUrl` LONGTEXT NULL,
    `defaultCard` LONGTEXT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
