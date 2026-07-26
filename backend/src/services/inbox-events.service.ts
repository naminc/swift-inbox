export type MailboxEvent = {
  type: "message";
  messageId: number;
  receivedAt: string;
};

type MailboxEventListener = (event: MailboxEvent) => void;

const listenersByAddress = new Map<string, Set<MailboxEventListener>>();

export function subscribeToMailboxEvents(
  address: string,
  listener: MailboxEventListener
) {
  let listeners = listenersByAddress.get(address);

  if (!listeners) {
    listeners = new Set();
    listenersByAddress.set(address, listeners);
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      listenersByAddress.delete(address);
    }
  };
}

export function publishMailboxEvent(address: string, event: MailboxEvent) {
  const listeners = listenersByAddress.get(address);

  if (!listeners) return;

  listeners.forEach(listener => listener(event));
}
