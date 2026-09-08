import crypto from "node:crypto";
import { Request, Response } from "express";
import { z } from "zod";
import env from "../configs/env";
import { receiveCloudflareEmail } from "../services/inbound.service";
import { ApiError } from "../utils/api-error";
import { ApiResponse } from "../utils/api-response";
import { AsyncHandler } from "../utils/async-handler";
import { logger } from "../utils/logger";

const MAX_INBOUND_TEXT_BODY_LENGTH = 5_500_000;
const MAX_INBOUND_HTML_BODY_LENGTH = 5_500_000;

const cloudflareInboundSchema = z.object({
  // SMTP envelope addresses are not always accepted by strict web-form email
  // validators (for example, providers may include an angle-address).
  to: z.string().trim().min(1).max(500),
  from: z.string().trim().min(1).max(500),
  subject: z.string().max(500).nullable().optional(),
  textBody: z.string().max(MAX_INBOUND_TEXT_BODY_LENGTH).nullable().optional(),
  htmlBody: z.string().max(MAX_INBOUND_HTML_BODY_LENGTH).nullable().optional(),
  rawPayload: z.unknown().optional()
});

function domainFromEmail(value: string) {
  return value.split("@")[1] || undefined;
}

function inboundPayloadMetadata(body: unknown) {
  if (!body || typeof body !== "object") return {};

  const record = body as Record<string, unknown>;

  return {
    toDomain:
      typeof record.to === "string" ? domainFromEmail(record.to) : undefined,
    fromDomain:
      typeof record.from === "string"
        ? domainFromEmail(record.from)
        : undefined,
    textBodyLength:
      typeof record.textBody === "string" ? record.textBody.length : undefined,
    htmlBodyLength:
      typeof record.htmlBody === "string" ? record.htmlBody.length : undefined
  };
}

function timingSafeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function verifyInboundSecret(req: Request) {
  const secret = req.header("x-inbound-secret");

  if (!secret || !timingSafeEqual(secret, env.INBOUND_WEBHOOK_SECRET)) {
    throw ApiError.unauthorized("Invalid inbound secret");
  }
}

export const postCloudflareInboundEmail = AsyncHandler(
  async (req: Request, res: Response) => {
    verifyInboundSecret(req);

    const result = cloudflareInboundSchema.safeParse(req.body);

    if (!result.success) {
      logger.warn(
        {
          ...inboundPayloadMetadata(req.body),
          fields: Object.keys(result.error.flatten().fieldErrors)
        },
        "[inbound]: Invalid inbound email payload"
      );

      throw ApiError.validation(
        "Invalid inbound email payload",
        result.error.flatten()
      );
    }

    const inboundResult = await receiveCloudflareEmail(result.data);

    return ApiResponse.ok(
      res,
      inboundResult.accepted
        ? "Inbound email accepted"
        : "Inbound email ignored",
      inboundResult
    );
  }
);
