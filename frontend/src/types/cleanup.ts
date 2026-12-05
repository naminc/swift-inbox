export type CleanupStats = {
  expiredMailboxes: number;
  purgeableMailboxes: number;
  purgeableMessages: number;
  messageRetentionDays: number;
  inactiveMailboxRetentionDays: number;
  totalMailboxes: number;
  totalMessages: number;
  nextRunHint: string | null;
};

export type CleanupResult = {
  deletedMailboxes: number;
  deletedMessages: number;
  messageRetentionDays: number;
  inactiveMailboxRetentionDays: number;
  ranAt: string;
};
