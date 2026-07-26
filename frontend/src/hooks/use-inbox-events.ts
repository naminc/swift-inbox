import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { API_URL } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

/**
 * Subscribes to the mailbox SSE stream and invalidates the messages query
 * whenever a new email arrives. Returns whether the stream is currently
 * connected so callers can relax their polling fallback.
 */
export function useInboxEvents(mailboxAddress: string, enabled: boolean) {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!mailboxAddress || !enabled) {
      setIsConnected(false);
      return;
    }

    const source = new EventSource(
      `${API_URL}/api/mailboxes/${encodeURIComponent(mailboxAddress)}/events`,
    );

    source.onopen = () => setIsConnected(true);

    source.onerror = () => setIsConnected(false);

    source.onmessage = () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.mailboxMessages(mailboxAddress),
      });
    };

    return () => {
      source.close();
      setIsConnected(false);
    };
  }, [enabled, mailboxAddress, queryClient]);

  return isConnected;
}
