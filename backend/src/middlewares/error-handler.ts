import { Request, Response, NextFunction } from "express";
import env from "../configs/env";

import { STATUS_CODES } from "../constants/status-codes";
import { ApiError } from "../utils/api-error";
import { logger } from "../utils/logger";

function isPayloadTooLargeError(err: Error) {
  const candidate = err as Error & {
    status?: number;
    statusCode?: number;
    type?: string;
  };

  return (
    candidate.type === "entity.too.large" ||
    candidate.status === STATUS_CODES.PAYLOAD_TOO_LARGE ||
    candidate.statusCode === STATUS_CODES.PAYLOAD_TOO_LARGE
  );
}

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (res.headersSent) {
    return next(err);
  }
  let statusCode = 500;
  let message = "Internal server error";
  let errors: unknown;
  const payloadTooLarge = isPayloadTooLargeError(err);

  if (payloadTooLarge) {
    statusCode = STATUS_CODES.PAYLOAD_TOO_LARGE;
    message = req.originalUrl.startsWith("/api/inbound")
      ? "Inbound payload is too large"
      : "Request payload is too large";
  } else if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  }

  const logLine = `${message} | ${statusCode} | ${req.method} ${req.originalUrl}`;

  if (payloadTooLarge || (err instanceof ApiError && err.isOperational)) {
    logger.warn(logLine);
  } else {
    logger.error(err, logLine);
  }

  const response = {
    success: false,
    message,
    statusCode,
    ...(errors !== undefined && { errors }),
    ...(env.NODE_ENV === "development" && { stack: err.stack })
  };

  res.status(statusCode).json(response);
};
