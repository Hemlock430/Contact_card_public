-- AlterTable
-- Adds one EMPTY optional column to ContactCard (custom headings for the public card's
-- sections). No existing row or value is changed or removed; every card keeps its current
-- headings ("Phone", "Email", ...) until someone renames them.
ALTER TABLE `ContactCard` ADD COLUMN `sectionTitles` TEXT NULL;
