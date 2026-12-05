CREATE TABLE `MailboxAccess` (
    `mailboxId` INTEGER NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    PRIMARY KEY (`mailboxId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MailboxAccess` ADD CONSTRAINT `MailboxAccess_mailboxId_fkey` FOREIGN KEY (`mailboxId`) REFERENCES `Mailbox`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX `Message_receivedAt_id_idx` ON `Message`(`receivedAt`, `id`);
