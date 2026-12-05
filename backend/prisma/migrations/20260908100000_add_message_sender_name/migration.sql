ALTER TABLE `Message`
    MODIFY `fromAddress` VARCHAR(254) NOT NULL,
    ADD COLUMN `fromName` VARCHAR(191) NULL AFTER `fromAddress`,
    MODIFY `subject` VARCHAR(500) NULL;
