import { Check, Copy, KeyRound, Loader2, Mail, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { EmailHtmlView } from "@/components/tempmail/EmailHtmlView";
import { copyText } from "@/lib/clipboard";
import { sanitizeEmailHtml } from "@/lib/email-html";
import { extractOtpCode } from "@/lib/otp";
import { cn } from "@/lib/utils";
import type { EmailListItem } from "@/types/message";

interface Props {
  email: EmailListItem | null;
  to: string;
  isDeleting?: boolean;
  onDelete?: (id: string) => void;
}

type ViewMode = "html" | "text";

export function EmailViewer({ email, to, isDeleting = false, onDelete }: Props) {
  const [viewMode, setViewMode] = useState<ViewMode>("html");
  const [showImages, setShowImages] = useState(false);
  const [otpCopyState, setOtpCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyResetTimer = useRef<number | null>(null);

  useEffect(() => {
    setViewMode("html");
    setShowImages(false);
    setOtpCopyState("idle");
  }, [email?.id]);

  useEffect(
    () => () => {
      if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    },
    [],
  );

  const sanitized = useMemo(
    () => (email?.htmlBody ? sanitizeEmailHtml(email.htmlBody, showImages) : null),
    [email?.htmlBody, showImages],
  );
  const otpCode = useMemo(
    () => (email ? extractOtpCode(email.subject, email.body) : null),
    [email],
  );

  const handleCopyOtp = async () => {
    if (!otpCode) return;

    try {
      await copyText(otpCode);
      setOtpCopyState("copied");

      if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
      copyResetTimer.current = window.setTimeout(() => setOtpCopyState("idle"), 1800);
    } catch {
      setOtpCopyState("failed");
      if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
      copyResetTimer.current = window.setTimeout(() => setOtpCopyState("idle"), 1800);
    }
  };

  if (!email) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center rounded-md border border-border bg-card p-8 text-center">
        <Mail className="h-10 w-10 text-muted-foreground/40" strokeWidth={1.5} />
        <p className="mt-3 text-sm text-muted-foreground">Select an email to read</p>
      </div>
    );
  }

  const hasHtml = Boolean(sanitized);
  const isHtmlMode = hasHtml && viewMode === "html";

  return (
    <div className="flex h-full min-h-[400px] flex-col rounded-md border border-border bg-card">
      <div className="border-b border-border p-4">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <h2 className="min-w-0 break-words text-base font-semibold">{email.subject}</h2>
          <div className="flex shrink-0 self-end items-center gap-2 sm:self-auto">
            {hasHtml && (
              <div className="inline-flex overflow-hidden rounded-md border border-border text-xs">
                {(["html", "text"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    aria-pressed={viewMode === mode}
                    className={cn(
                      "px-2.5 py-1.5 font-medium uppercase tracking-wide",
                      viewMode === mode
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(email.id)}
                disabled={isDeleting}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground hover:border-destructive/40 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Delete message"
                title="Delete message"
              >
                {isDeleting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>
        <dl className="mt-3 grid gap-1 text-xs">
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 text-muted-foreground">From</dt>
            <dd className="min-w-0 flex-1 sm:flex sm:flex-wrap sm:gap-x-1">
              <span className="block break-words font-medium">{email.from}</span>
              <span className="block break-all text-muted-foreground">
                &lt;{email.fromEmail}&gt;
              </span>
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 text-muted-foreground">To</dt>
            <dd className="min-w-0 flex-1 break-all font-mono">{to}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 text-muted-foreground">Time</dt>
            <dd>{email.time}</dd>
          </div>
        </dl>
        {otpCode && (
          <div className="mt-3 flex min-w-0 items-center gap-2 border-t border-border pt-3">
            <KeyRound className="h-4 w-4 shrink-0 text-primary" />
            <span className="text-xs text-muted-foreground">Verification code</span>
            <code className="ml-auto text-sm font-semibold">{otpCode}</code>
            <button
              type="button"
              onClick={() => void handleCopyOtp()}
              className="inline-flex h-8 min-w-[72px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-border px-2 text-xs font-medium hover:bg-accent"
              aria-label="Copy verification code"
              title="Copy verification code"
            >
              {otpCopyState === "copied" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {otpCopyState === "copied" ? "Copied" : otpCopyState === "failed" ? "Failed" : "Copy"}
            </button>
          </div>
        )}
      </div>
      {isHtmlMode && sanitized ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {!showImages && sanitized.blockedImageCount > 0 && (
            <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
              <span>Remote images are blocked for privacy.</span>
              <button
                type="button"
                onClick={() => setShowImages(true)}
                className="shrink-0 font-medium text-primary hover:underline"
              >
                Show images
              </button>
            </div>
          )}
          <EmailHtmlView html={sanitized.html} />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 text-sm leading-relaxed break-words whitespace-pre-wrap">
          {email.body}
        </div>
      )}
    </div>
  );
}
