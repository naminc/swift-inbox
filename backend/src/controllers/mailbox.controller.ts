import { Request, Response } from "express";
import { STATUS_CODES } from "../constants/status-codes";
import {
  subscribeToMailboxEvents,
  type MailboxEvent
} from "../services/inbox-events.service";
import {
  assertMailboxReadable,
  createMailbox,
  deleteAllMailboxes,
  deleteMailbox,
  getMailboxByAddress,
  listMailboxes,
  listMailboxMessages,
  listMailboxMessagesForAdmin,
  renewMailbox
} from "../services/mailbox.service";
import { ApiError } from "../utils/api-error";
import { ApiResponse } from "../utils/api-response";
import { AsyncHandler } from "../utils/async-handler";
import { getStringParam } from "../utils/params";
import {
  addressSchema,
  createMailboxSchema,
  deleteAllMailboxesSchema,
  renewMailboxSchema
} from "../validators/mailbox.validators";

function getAddressParam(req: Request) {
  const value = getStringParam(req, "address", "Invalid mailbox address");

  const result = addressSchema.safeParse(value);

  if (!result.success) {
    throw ApiError.badRequest(
      "Invalid mailbox address",
      result.error.flatten()
    );
  }

  return result.data;
}

export const postMailbox = AsyncHandler(async (req: Request, res: Response) => {
  const result = createMailboxSchema.safeParse(req.body);

  if (!result.success) {
    throw ApiError.validation(
      "Invalid mailbox payload",
      result.error.flatten()
    );
  }

  const isAdmin = Boolean(res.locals.admin);

  const mailbox = await createMailbox(result.data, { isAdmin });

  return ApiResponse.created(res, "Mailbox created", mailbox);
});

export const getMailboxes = AsyncHandler(
  async (_req: Request, res: Response) => {
    const mailboxes = await listMailboxes(res.locals.query);

    return ApiResponse.ok(res, "Mailboxes fetched", mailboxes);
  }
);

export const getMailbox = AsyncHandler(async (req: Request, res: Response) => {
  const mailbox = await getMailboxByAddress(getAddressParam(req));

  return ApiResponse.ok(res, "Mailbox fetched", mailbox);
});

export const patchMailboxRenew = AsyncHandler(
  async (req: Request, res: Response) => {
    const result = renewMailboxSchema.safeParse(req.body ?? {});

    if (!result.success) {
      throw ApiError.validation(
        "Invalid renew mailbox payload",
        result.error.flatten()
      );
    }

    const mailbox = await renewMailbox(getAddressParam(req), result.data);

    return ApiResponse.ok(res, "Mailbox renewed", mailbox);
  }
);

export const removeMailbox = AsyncHandler(
  async (req: Request, res: Response) => {
    await deleteMailbox(getAddressParam(req));

    return ApiResponse.Success(res, "Mailbox deleted", null, STATUS_CODES.OK);
  }
);

export const removeAllMailboxes = AsyncHandler(
  async (req: Request, res: Response) => {
    const result = deleteAllMailboxesSchema.safeParse(req.body);

    if (!result.success) {
      throw ApiError.validation(
        "Invalid delete all mailboxes payload",
        result.error.flatten()
      );
    }

    return ApiResponse.ok(
      res,
      "All mailboxes deleted",
      await deleteAllMailboxes()
    );
  }
);

export const getMailboxMessages = AsyncHandler(
  async (req: Request, res: Response) => {
    const messages = await listMailboxMessages(getAddressParam(req));

    return ApiResponse.ok(res, "Mailbox messages fetched", messages);
  }
);

const SSE_HEARTBEAT_MS = 30_000;

export const getMailboxEvents = AsyncHandler(
  async (req: Request, res: Response) => {
    const mailbox = await getMailboxByAddress(getAddressParam(req));

    assertMailboxReadable(mailbox);

    res.writeHead(STATUS_CODES.OK, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    res.write("retry: 5000\n\n");

    const sendEvent = (event: MailboxEvent) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const unsubscribe = subscribeToMailboxEvents(mailbox.address, sendEvent);

    const heartbeat = setInterval(() => {
      res.write(": heartbeat\n\n");
    }, SSE_HEARTBEAT_MS);

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  }
);

export const getAdminMailboxMessages = AsyncHandler(
  async (req: Request, res: Response) => {
    const messages = await listMailboxMessagesForAdmin(getAddressParam(req));

    return ApiResponse.ok(res, "Mailbox messages fetched", messages);
  }
);
