import crypto from "node:crypto";
import prisma from "../configs/prisma";
import { ApiError } from "../utils/api-error";

export function createMailboxCapability() {
  const token = crypto.randomBytes(32).toString("hex");
  return {
    token,
    tokenHash: crypto.createHash("sha256").update(token).digest("hex")
  };
}

export function verifyMailboxCapability(
  token: string | undefined,
  tokenHash: string
) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return false;
  const actual = Buffer.from(
    crypto.createHash("sha256").update(token).digest("hex"),
    "hex"
  );
  const expected = Buffer.from(tokenHash, "hex");
  return (
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected)
  );
}

export async function assertMailboxAccess(
  address: string,
  token: string | undefined
) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    throw ApiError.notFound("Mailbox not found");
  }

  const access = await prisma.mailboxAccess.findFirst({
    where: { mailbox: { address } },
    select: { tokenHash: true }
  });

  if (!access) {
    throw ApiError.notFound("Mailbox not found");
  }

  if (!verifyMailboxCapability(token, access.tokenHash)) {
    throw ApiError.notFound("Mailbox not found");
  }
}
