-- Track the point from which messages are visible to public mailbox users.
ALTER TABLE `Mailbox`
  ADD COLUMN `publicVisibleFrom` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- Keep existing active inboxes usable after the migration. If an expired inbox
-- is later renewed, the application will move this timestamp forward.
UPDATE `Mailbox`
SET `publicVisibleFrom` = `createdAt`;

CREATE INDEX `Mailbox_publicVisibleFrom_idx` ON `Mailbox`(`publicVisibleFrom`);
