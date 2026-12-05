import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useInboxEvents } from "@/hooks/use-inbox-events";
import { deleteMessage, getMailboxMessages, markMessageRead } from "@/lib/api";
import { mapInboxMessage } from "@/lib/email-content";
import { errorMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import type { EmailListItem } from "@/types/message";
import type { InboxMessage } from "@/types/message";

const EMPTY_EMAILS: EmailListItem[] = [];

export function useInboxMessages(
  mailboxAddress: string,
  mailboxToken: string | null,
  isMailboxExpired: boolean,
  publicVisibleFrom: string | null,
) {
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isRefreshPending, setIsRefreshPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentMailboxAddressRef = useRef(mailboxAddress);
  currentMailboxAddressRef.current = mailboxAddress;
  const messagesKey = useMemo(
    () => [...queryKeys.mailboxMessages(mailboxAddress), mailboxToken, publicVisibleFrom] as const,
    [mailboxAddress, mailboxToken, publicVisibleFrom],
  );

  const isStreamConnected = useInboxEvents(
    mailboxAddress,
    mailboxToken,
    Boolean(mailboxAddress && mailboxToken) && !isMailboxExpired,
  );

  const messagesQuery = useQuery({
    queryKey: messagesKey,
    queryFn: () => getMailboxMessages(mailboxAddress, mailboxToken!),
    enabled: Boolean(mailboxAddress && mailboxToken) && !isMailboxExpired,
    refetchInterval:
      mailboxAddress && !isMailboxExpired ? (isStreamConnected ? 30000 : 5000) : false,
    refetchIntervalInBackground: false,
    select: (messages) => messages.map(mapInboxMessage),
  });

  const markMessageReadMutation = useMutation({
    mutationFn: ({
      messageId,
      mailboxAddress: addr,
      isRead,
      token,
    }: {
      messageId: number;
      mailboxAddress: string;
      isRead: boolean;
      token: string;
    }) => markMessageRead(messageId, addr, token, isRead),
  });

  const deleteMessageMutation = useMutation({
    mutationFn: ({
      messageId,
      mailboxAddress: addr,
      token,
    }: {
      messageId: number;
      mailboxAddress: string;
      token: string;
    }) => deleteMessage(messageId, addr, token),
    onSuccess: (_data, { messageId, mailboxAddress: addr }) => {
      queryClient.setQueriesData<InboxMessage[]>(
        { queryKey: queryKeys.mailboxMessages(addr) },
        (cur) => cur?.filter((m) => m.id !== messageId),
      );
      if (currentMailboxAddressRef.current === addr) {
        setActiveId((cur) => (cur === String(messageId) ? null : cur));
        setError(null);
      }
    },
  });

  const emails = isMailboxExpired ? EMPTY_EMAILS : (messagesQuery.data ?? EMPTY_EMAILS);
  const active = emails.find((item) => item.id === activeId) ?? null;
  const isMessagesLoading = Boolean(mailboxAddress) && !isMailboxExpired && messagesQuery.isPending;

  useEffect(() => {
    setError(null);
    setActiveId(null);
  }, [mailboxAddress, mailboxToken, publicVisibleFrom]);

  useEffect(() => {
    if (isMailboxExpired) {
      setError(null);
      setActiveId(null);
    }
  }, [isMailboxExpired]);

  useEffect(() => {
    if (
      mailboxAddress &&
      !isMailboxExpired &&
      messagesQuery.isError &&
      currentMailboxAddressRef.current === mailboxAddress
    ) {
      setError(errorMessage(messagesQuery.error, "Could not load inbox messages"));
    }
  }, [
    isMailboxExpired,
    mailboxAddress,
    messagesQuery.error,
    messagesQuery.errorUpdatedAt,
    messagesQuery.isError,
  ]);

  useEffect(() => {
    if (messagesQuery.isSuccess && currentMailboxAddressRef.current === mailboxAddress) {
      setError(null);
    }
  }, [mailboxAddress, messagesQuery.dataUpdatedAt, messagesQuery.isSuccess]);

  useEffect(() => {
    setActiveId((cur) => (cur && emails.some((e) => e.id === cur) ? cur : null));
  }, [emails]);

  const handleSelect = useCallback(
    (id: string) => {
      setError(null);
      setActiveId(id);
      const messageId = Number(id);
      if (!Number.isInteger(messageId) || !mailboxAddress || !mailboxToken) return;

      queryClient.setQueryData<InboxMessage[]>(messagesKey, (cur) =>
        cur?.map((m) => (m.id === messageId ? { ...m, isRead: true } : m)),
      );

      markMessageReadMutation.mutate(
        { messageId, mailboxAddress, token: mailboxToken, isRead: true },
        {
          onError: (err) => {
            if (currentMailboxAddressRef.current !== mailboxAddress) return;
            setError(errorMessage(err, "Could not mark message as read"));
            void queryClient.invalidateQueries({
              queryKey: queryKeys.mailboxMessages(mailboxAddress),
            });
          },
        },
      );
    },
    [mailboxAddress, mailboxToken, markMessageReadMutation, messagesKey, queryClient, setError],
  );

  const handleDeleteMessage = useCallback(
    (id: string) => {
      const messageId = Number(id);
      if (!Number.isInteger(messageId) || !mailboxAddress || !mailboxToken) return;
      setError(null);
      deleteMessageMutation.mutate(
        { messageId, mailboxAddress, token: mailboxToken },
        {
          onError: (err) => {
            if (currentMailboxAddressRef.current !== mailboxAddress) return;
            setError(errorMessage(err, "Could not delete message"));
          },
        },
      );
    },
    [deleteMessageMutation, mailboxAddress, mailboxToken, setError],
  );

  const refetchMessages = useCallback(() => {
    setError(null);
    return messagesQuery.refetch();
  }, [messagesQuery]);

  const clearError = useCallback(() => setError(null), []);

  return {
    emails,
    error,
    active,
    activeId,
    isMessagesLoading,
    isRefreshPending,
    setIsRefreshPending,
    clearError,
    isDeletingMessage: deleteMessageMutation.isPending,
    handleSelect,
    handleDeleteMessage,
    refetchMessages,
  };
}
