import { randomUUID } from 'node:crypto';

import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Accept an incoming id only if it is short and safe to put in logs. */
const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Gives every request an id, reusing a valid incoming `X-Request-Id`.
 * The id is echoed in the response header and written in every log line,
 * so a user-reported error can be found in the logs.
 */
export function requestIdMiddleware(request: Request, response: Response, next: NextFunction) {
  const incoming = request.header(REQUEST_ID_HEADER);
  const requestId = incoming && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();

  request.headers[REQUEST_ID_HEADER] = requestId;
  response.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}

export function getRequestId(request: Request): string {
  return request.header(REQUEST_ID_HEADER) ?? 'unknown';
}
