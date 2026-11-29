-- AlterTable
-- Adds one EMPTY optional column to ContactCard (the QR code style: colors, icon shape
-- and size). No existing row or value is changed or removed; every card keeps its
-- current black-on-white QR code until someone edits it.
ALTER TABLE `ContactCard` ADD COLUMN `qrStyle` TEXT NULL;
