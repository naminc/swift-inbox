export type MailboxEvent = {
  type: "message";
  messageId: number;
  receivedAt: string;
};

type MailboxEventListener = (event: MailboxEvent) => void;

const listenersByMailboxId = new Map<number, Set<MailboxEventListener>>();

export function subscribeToMailboxEvents(
  mailboxId: number,
  listener: MailboxEventListener
) {
  let listeners = listenersByMailboxId.get(mailboxId);

  if (!listeners) {
    listeners = new Set();
    listenersByMailboxId.set(mailboxId, listeners);
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      listenersByMailboxId.delete(mailboxId);
    }
  };
}

export function publishMailboxEvent(mailboxId: number, event: MailboxEvent) {
  const listeners = listenersByMailboxId.get(mailboxId);

  if (!listeners) return;

  listeners.forEach(listener => listener(event));
}
