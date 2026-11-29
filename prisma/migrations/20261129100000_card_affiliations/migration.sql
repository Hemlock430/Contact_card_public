-- AlterTable
-- Adds two EMPTY optional columns to ContactCard. No existing row or value is
-- changed or removed; cards keep working exactly as before until someone fills them.
ALTER TABLE `ContactCard` ADD COLUMN `organizationUrl` TEXT NULL,
    ADD COLUMN `affiliations` TEXT NULL;
