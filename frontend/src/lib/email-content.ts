import { formatRelativeTime } from "@/lib/date";
import type { EmailListItem, InboxMessage } from "@/types/message";

type ReadableMessage = {
  textBody?: string | null;
  htmlBody?: string | null;
};

const TEXT_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

export function decodeTextEntities(value: string) {
  return value.replace(
    /&(?:#(\d+)|#x([\da-f]+)|(nbsp|amp|lt|gt|quot|apos|#39));/gi,
    (
      entity,
      decimal: string | undefined,
      hexadecimal: string | undefined,
      named: string | undefined,
    ) => {
      if (decimal || hexadecimal) {
        const codePoint = Number.parseInt(decimal ?? hexadecimal ?? "", decimal ? 10 : 16);

        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return entity;
        }
      }

      return TEXT_ENTITIES[(named ?? "").toLowerCase()] ?? entity;
    },
  );
}

export function normalizePlainText(value: string) {
  return decodeTextEntities(value)
    .replace(/\u00a0/g, " ")
    .replace(/[^\S\r\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function stripHtml(value: string) {
  return normalizePlainText(
    value
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
      .replace(/<br\s*\/?\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  );
}

export function readableMessageBody(message: ReadableMessage) {
  return message.textBody?.trim()
    ? normalizePlainText(message.textBody)
    : message.htmlBody
      ? stripHtml(message.htmlBody)
      : "";
}

export function removeRepeatedSubject(body: string, subject: string) {
  const normalizedBody = body.replace(/\s+/g, " ").trim();
  const normalizedSubject = subject.replace(/\s+/g, " ").trim();

  if (
    !normalizedSubject ||
    !normalizedBody.toLocaleLowerCase().startsWith(normalizedSubject.toLocaleLowerCase())
  ) {
    return normalizedBody;
  }

  return normalizedBody
    .slice(normalizedSubject.length)
    .replace(/^[\s:|\-–—]+/, "")
    .trim();
}

export function previewText(value: string, maxLength = 180) {
  const normalized = value.replace(/\s+/g, " ").trim();

  if (!normalized) return "No readable body.";

  return normalized.length > maxLength
    ? `${normalized.slice(0, Math.max(0, maxLength - 3))}...`
    : normalized;
}

export function senderName(address: string) {
  const [localPart] = address.split("@");
  const cleaned = localPart.replace(/[._-]+/g, " ").trim();

  if (!cleaned) return address;

  return cleaned.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function mapInboxMessage(message: InboxMessage): EmailListItem {
  const body = readableMessageBody(message);
  const subject = message.subject?.trim() || "(No subject)";

  return {
    id: String(message.id),
    from: message.fromName?.trim() || senderName(message.fromAddress),
    fromEmail: message.fromAddress,
    subject,
    preview: previewText(removeRepeatedSubject(body, subject)),
    body: body || "No readable body.",
    htmlBody: message.htmlBody?.trim() || null,
    time: formatRelativeTime(message.receivedAt),
    unread: !message.isRead,
  };
}
