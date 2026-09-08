import type { Prisma } from "@prisma/client";
import { simpleParser } from "mailparser";
import { z } from "zod";
import prisma from "../configs/prisma";
import { publishMailboxEvent } from "./inbox-events.service";
import { assertMaintenanceModeDisabled } from "./settings.service";
import { ApiError } from "../utils/api-error";
import { logger } from "../utils/logger";

export type CloudflareInboundEmailInput = {
  to: string;
  from: string;
  subject?: string | null;
  textBody?: string | null;
  htmlBody?: string | null;
  rawPayload?: unknown;
};

type InboundRejectReason = "mailbox_not_found" | "mailbox_expired";

type InboundResult =
  | {
      accepted: true;
      messageId: number;
      mailboxId: number;
      deletedOldMessages?: number;
    }
  | {
      accepted: false;
      reason: InboundRejectReason;
    };

const mailboxAddressSchema = z
  .string()
  .max(254)
  .refine(value => {
    const atIndex = value.lastIndexOf("@");

    return (
      atIndex > 0 &&
      atIndex < value.length - 1 &&
      !/\s/.test(value) &&
      !value.includes("<") &&
      !value.includes(">")
    );
  }, "Invalid email address");

function extractMailboxAddress(value: string) {
  const trimmed = value.trim();
  const angleAddress = trimmed.match(/<\s*([^<>]+)\s*>\s*$/);

  return (angleAddress?.[1] ?? trimmed).trim().toLowerCase();
}

function normalizeEmail(value: string, field: "to" | "from") {
  const normalized = extractMailboxAddress(value);
  const result = mailboxAddressSchema.safeParse(normalized);

  if (!result.success) {
    throw ApiError.validation("Invalid inbound email address", {
      fieldErrors: {
        [field]: result.error.issues.map(issue => issue.message)
      }
    });
  }

  return result.data;
}

function normalizeNullableText(value: string | null | undefined) {
  if (value === undefined || value === null) return null;

  return value.trim() || null;
}

function truncate(value: string | null, maxLength: number) {
  return value ? value.slice(0, maxLength) : null;
}

const NAMED_TEXT_ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "\u0027",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: "\u0022"
};

function decodeTextEntities(value: string) {
  return value.replace(
    /&(?:#(\d+)|#x([\da-f]+)|(nbsp|amp|lt|gt|quot|apos|#39));/gi,
    (
      entity,
      decimal: string | undefined,
      hexadecimal: string | undefined,
      named: string | undefined
    ) => {
      if (decimal || hexadecimal) {
        const codePoint = Number.parseInt(
          decimal ?? hexadecimal ?? "",
          decimal ? 10 : 16
        );

        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return entity;
        }
      }

      return NAMED_TEXT_ENTITIES[(named ?? "").toLowerCase()] ?? entity;
    }
  );
}

function normalizePlainText(value: string | null | undefined) {
  const normalized = normalizeNullableText(value);

  if (!normalized) return null;

  return decodeTextEntities(normalized)
    .replace(/\u00a0/g, " ")
    .replace(/[^\S\r\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function stripHtml(value: string) {
  return (
    normalizePlainText(
      value
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
        .replace(/<br\s*\/?\s*>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    ) ?? ""
  );
}

function parsedSenderAddress(value: string | undefined, fallback: string) {
  if (!value) return fallback;

  try {
    return normalizeEmail(value, "from");
  } catch {
    return fallback;
  }
}

function toPrismaJson(value: unknown) {
  if (value === undefined) return undefined;

  return value as Prisma.InputJsonValue;
}

async function parseInboundContent(
  input: CloudflareInboundEmailInput,
  envelopeFrom: string
) {
  const raw = normalizeNullableText(input.textBody);
  const fallbackHtml = normalizeNullableText(input.htmlBody);
  const fallbackSubject =
    normalizeNullableText(input.subject) ?? "(No subject)";

  if (!raw) {
    return {
      fromAddress: envelopeFrom,
      fromName: null,
      subject: fallbackSubject,
      textBody: fallbackHtml ? stripHtml(fallbackHtml) : null,
      htmlBody: fallbackHtml
    };
  }

  try {
    const parsed = await simpleParser(raw);
    const parsedHtml = typeof parsed.html === "string" ? parsed.html : null;
    const htmlBody = normalizeNullableText(parsedHtml) ?? fallbackHtml;
    const sender = parsed.from?.value[0];

    return {
      fromAddress: parsedSenderAddress(sender?.address, envelopeFrom),
      fromName: truncate(normalizeNullableText(sender?.name), 191),
      subject: truncate(
        normalizeNullableText(parsed.subject) ?? fallbackSubject,
        500
      ),
      textBody:
        normalizePlainText(parsed.text) ??
        (htmlBody ? stripHtml(htmlBody) : raw),
      htmlBody
    };
  } catch (error) {
    logger.warn(error, "[inbound]: Could not parse raw MIME email");

    return {
      fromAddress: envelopeFrom,
      fromName: null,
      subject: truncate(fallbackSubject, 500),
      textBody: fallbackHtml
        ? stripHtml(fallbackHtml)
        : normalizePlainText(raw),
      htmlBody: fallbackHtml
    };
  }
}

const PRUNE_BUFFER = 5;

async function enforceMailboxMessageLimit(
  mailboxId: number,
  maxMessages: number
) {
  const total = await prisma.message.count({
    where: { mailboxId }
  });

  if (total <= maxMessages) return 0;

  const overflow = total - maxMessages + PRUNE_BUFFER;
  const oldMessages = await prisma.message.findMany({
    where: { mailboxId },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    take: overflow,
    select: { id: true }
  });

  if (oldMessages.length === 0) return 0;

  const result = await prisma.message.deleteMany({
    where: {
      id: {
        in: oldMessages.map(message => message.id)
      }
    }
  });

  return result.count;
}

export async function receiveCloudflareEmail(
  input: CloudflareInboundEmailInput
): Promise<InboundResult> {
  const settings = await assertMaintenanceModeDisabled();
  const to = normalizeEmail(input.to, "to");
  const from = normalizeEmail(input.from, "from");

  const mailbox = await prisma.mailbox.findUnique({
    where: { address: to },
    select: {
      id: true,
      address: true,
      expiresAt: true
    }
  });

  if (!mailbox) {
    logger.info(
      { toDomain: to.split("@")[1], reason: "mailbox_not_found" },
      "[inbound]: Email ignored"
    );

    return {
      accepted: false,
      reason: "mailbox_not_found"
    };
  }

  if (mailbox.expiresAt && mailbox.expiresAt <= new Date()) {
    logger.info(
      { mailboxId: mailbox.id, reason: "mailbox_expired" },
      "[inbound]: Email ignored"
    );

    return {
      accepted: false,
      reason: "mailbox_expired"
    };
  }

  const parsedContent = await parseInboundContent(input, from);

  const message = await prisma.message.create({
    data: {
      mailboxId: mailbox.id,
      fromAddress: parsedContent.fromAddress,
      fromName: parsedContent.fromName,
      subject: parsedContent.subject,
      textBody: parsedContent.textBody,
      htmlBody: parsedContent.htmlBody,
      ...(input.rawPayload !== undefined && {
        rawPayload: toPrismaJson(input.rawPayload)
      })
    },
    select: {
      id: true,
      mailboxId: true,
      receivedAt: true
    }
  });

  publishMailboxEvent(mailbox.address, {
    type: "message",
    messageId: message.id,
    receivedAt: message.receivedAt.toISOString()
  });

  const deletedOldMessages = await enforceMailboxMessageLimit(
    mailbox.id,
    settings.maxMailboxMessages
  );

  if (deletedOldMessages > 0) {
    logger.info(
      { mailboxId: mailbox.id, deletedOldMessages },
      "[inbound]: Old mailbox messages pruned"
    );
  }

  logger.info(
    { messageId: message.id, mailboxId: message.mailboxId },
    "[inbound]: Email accepted"
  );

  return {
    accepted: true,
    messageId: message.id,
    mailboxId: message.mailboxId,
    ...(deletedOldMessages > 0 && { deletedOldMessages })
  };
}
