import env from "../configs/env";
import prisma from "../configs/prisma";
import { getSettings } from "./settings.service";

const BATCH_SIZE = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

function cutoff(days: number) {
  return new Date(Date.now() - days * DAY_MS);
}

export async function getCleanupStats() {
  const settings = await getSettings();
  const messageCutoff = cutoff(settings.adminMessageRetentionDays);
  const mailboxCutoff = cutoff(
    Math.max(
      settings.adminMessageRetentionDays,
      settings.inactiveMailboxRetentionDays
    )
  );
  const [
    expiredMailboxes,
    purgeableMailboxes,
    purgeableMessages,
    totalMailboxes,
    totalMessages
  ] = await prisma.$transaction([
    prisma.mailbox.count({ where: { expiresAt: { lte: new Date() } } }),
    prisma.mailbox.count({
      where: {
        expiresAt: { lte: new Date() },
        updatedAt: { lte: mailboxCutoff },
        messages: { none: {} }
      }
    }),
    prisma.message.count({ where: { receivedAt: { lt: messageCutoff } } }),
    prisma.mailbox.count(),
    prisma.message.count()
  ]);
  return {
    expiredMailboxes,
    purgeableMailboxes,
    purgeableMessages,
    messageRetentionDays: settings.adminMessageRetentionDays,
    inactiveMailboxRetentionDays: settings.inactiveMailboxRetentionDays,
    totalMailboxes,
    totalMessages,
    nextRunHint: `Every ${env.CLEANUP_INTERVAL_SECONDS} seconds`
  };
}

export async function cleanupExpiredMailboxes() {
  const settings = await getSettings();
  const messageCutoff = cutoff(settings.adminMessageRetentionDays);
  const mailboxCutoff = cutoff(
    Math.max(
      settings.adminMessageRetentionDays,
      settings.inactiveMailboxRetentionDays
    )
  );
  let deletedMessages = 0;
  let deletedMailboxes = 0;

  for (;;) {
    const old = await prisma.message.findMany({
      where: { receivedAt: { lt: messageCutoff } },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      take: BATCH_SIZE,
      select: { id: true }
    });
    if (!old.length) break;
    deletedMessages += (
      await prisma.message.deleteMany({
        where: { id: { in: old.map(message => message.id) } }
      })
    ).count;
  }

  for (;;) {
    const old = await prisma.mailbox.findMany({
      where: {
        expiresAt: { lte: new Date() },
        updatedAt: { lte: mailboxCutoff },
        messages: { none: {} }
      },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
      select: { id: true }
    });
    if (!old.length) break;
    const result = await prisma.mailbox.deleteMany({
      where: {
        id: { in: old.map(mailbox => mailbox.id) },
        expiresAt: { lte: new Date() },
        updatedAt: { lte: mailboxCutoff },
        messages: { none: {} }
      }
    });
    deletedMailboxes += result.count;
    if (!result.count) break;
  }

  return {
    deletedMailboxes,
    deletedMessages,
    messageRetentionDays: settings.adminMessageRetentionDays,
    inactiveMailboxRetentionDays: settings.inactiveMailboxRetentionDays,
    ranAt: new Date().toISOString()
  };
}
