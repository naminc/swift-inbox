import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";

import { StatusMessage } from "@/components/feedback/StatusMessage";
import { EmailHtmlView } from "@/components/tempmail/EmailHtmlView";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/date";
import { readableMessageBody } from "@/lib/email-content";
import { sanitizeEmailHtml } from "@/lib/email-html";
import { cn } from "@/lib/utils";
import type { InboxMessage } from "@/types/message";
import type { MailboxListItem } from "@/types/mailbox";

type MailboxMessagesDialogProps = {
  mailbox: MailboxListItem | null;
  messages: InboxMessage[];
  error: string | null;
  isLoading: boolean;
  onClose: () => void;
};

type ViewMode = "html" | "text";

export function MailboxMessagesDialog({
  mailbox,
  messages,
  error,
  isLoading,
  onClose,
}: MailboxMessagesDialogProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("text");
  const [showImages, setShowImages] = useState(false);
  const selected = messages.find((message) => message.id === selectedId) ?? null;
  const sanitized = useMemo(
    () => (selected?.htmlBody ? sanitizeEmailHtml(selected.htmlBody, showImages) : null),
    [selected?.htmlBody, showImages],
  );
  const hasHtml = Boolean(sanitized?.html);

  const openMessage = (message: InboxMessage) => {
    setSelectedId(message.id);
    setViewMode(message.htmlBody?.trim() ? "html" : "text");
    setShowImages(false);
  };

  const backToList = () => {
    setSelectedId(null);
    setShowImages(false);
  };

  return (
    <Dialog open={Boolean(mailbox)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="grid h-[min(82dvh,720px)] w-[calc(100vw-2rem)] max-w-3xl min-w-0 grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden p-0">
        <DialogHeader className="min-w-0 border-b border-border p-4 pr-12 text-left">
          <div className="flex min-w-0 items-center gap-2">
            {selected && (
              <button
                type="button"
                onClick={backToList}
                aria-label="Back to messages"
                title="Back to messages"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border hover:bg-accent"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <DialogTitle className="min-w-0 truncate text-base">
              {selected ? "Message details" : "Mailbox messages"}
            </DialogTitle>
          </div>
          <DialogDescription className="break-all">
            {mailbox?.address ?? "Selected mailbox"}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
          {error && (
            <StatusMessage tone="error" className="m-3 mb-0 px-3 py-2">
              {error}
            </StatusMessage>
          )}

          {selected ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="shrink-0 border-b border-border p-4">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                  <h3 className="min-w-0 flex-1 break-words text-sm font-semibold">
                    {selected.subject?.trim() || "(No subject)"}
                  </h3>
                  <Badge variant="outline">{selected.isRead ? "Read" : "Unread"}</Badge>
                </div>
                <dl className="mt-3 grid gap-1.5 text-xs">
                  <div className="flex gap-2">
                    <dt className="w-12 shrink-0 text-muted-foreground">From</dt>
                    <dd className="min-w-0 break-all">
                      {selected.fromName?.trim() && (
                        <span className="mr-1 font-medium break-words">{selected.fromName}</span>
                      )}
                      &lt;{selected.fromAddress}&gt;
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-12 shrink-0 text-muted-foreground">To</dt>
                    <dd className="min-w-0 break-all">{mailbox?.address}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-12 shrink-0 text-muted-foreground">Time</dt>
                    <dd>{formatDateTime(selected.receivedAt)}</dd>
                  </div>
                </dl>
                <div className="mt-3 inline-flex overflow-hidden rounded-md border border-border text-xs">
                  {(["html", "text"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      disabled={mode === "html" && !hasHtml}
                      aria-pressed={viewMode === mode}
                      className={cn(
                        "px-3 py-1.5 font-medium uppercase disabled:cursor-not-allowed disabled:opacity-40",
                        viewMode === mode
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {viewMode === "html" && sanitized?.html ? (
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
                  {!showImages && sanitized.blockedImageCount > 0 && (
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
                      <span>Remote images are blocked for privacy.</span>
                      <button
                        type="button"
                        onClick={() => setShowImages(true)}
                        className="font-medium text-primary hover:underline"
                      >
                        Show images
                      </button>
                    </div>
                  )}
                  <EmailHtmlView html={sanitized.html} />
                </div>
              ) : (
                <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 text-sm leading-6 break-all whitespace-pre-wrap">
                  {readableMessageBody(selected) || "(No readable body)"}
                </div>
              )}
            </div>
          ) : isLoading ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              This mailbox has no messages.
            </div>
          ) : (
            <div className="min-h-0 overflow-y-auto">
              {messages.map((message) => (
                <button
                  key={message.id}
                  type="button"
                  onClick={() => openMessage(message)}
                  className="block w-full min-w-0 border-b border-border p-3 text-left hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring last:border-b-0"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {message.subject ?? "(No subject)"}
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">
                        {message.fromName
                          ? `${message.fromName} <${message.fromAddress}>`
                          : message.fromAddress}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="outline">{message.isRead ? "Read" : "Unread"}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(message.receivedAt)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-6 break-words text-muted-foreground">
                    {readableMessageBody(message) || "(No readable body)"}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
