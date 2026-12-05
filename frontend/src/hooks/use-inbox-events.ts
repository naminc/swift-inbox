import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { API_URL } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

export function useInboxEvents(mailboxAddress: string, token: string | null, enabled: boolean) {
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!mailboxAddress || !token || !enabled) return;

    const controller = new AbortController();
    let retryTimer: number | undefined;

    const connect = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/mailboxes/${encodeURIComponent(mailboxAddress)}/events`,
          {
            credentials: "include",
            headers: { "X-Mailbox-Token": token },
            signal: controller.signal,
          },
        );
        if (!response.ok || !response.body) return;

        setIsConnected(true);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            if (frame.split("\n").some((line) => line.startsWith("data:"))) {
              void queryClient.invalidateQueries({
                queryKey: queryKeys.mailboxMessages(mailboxAddress),
              });
            }
            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch {
        // Polling remains active while the stream is disconnected.
      } finally {
        setIsConnected(false);
        if (!controller.signal.aborted) retryTimer = window.setTimeout(() => void connect(), 5000);
      }
    };

    void connect();
    return () => {
      controller.abort();
      window.clearTimeout(retryTimer);
      setIsConnected(false);
    };
  }, [enabled, mailboxAddress, queryClient, token]);

  return isConnected;
}
