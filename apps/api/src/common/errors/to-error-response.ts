import { ERROR_TYPES, type ApiError, type ErrorType } from '@cv-review/shared';
import { HttpException } from '@nestjs/common';

import { AppError } from './app-error.js';

export interface ErrorResponse {
  status: number;
  body: { error: ApiError };
}

/** Messages for errors raised by the framework rather than by our own code. */
const FALLBACK_MESSAGES = {
  invalid_input: 'The request is not valid.',
  not_found: 'This address does not exist.',
  rate_limited: 'Too many requests. Please wait a moment and try again.',
  internal: 'Something went wrong on our side. Please try again.',
} as const;

const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;

function build(
  type: ErrorType,
  message: string,
  status: number = ERROR_TYPES[type].httpStatus,
): ErrorResponse {
  return { status, body: { error: { type, message, retryable: ERROR_TYPES[type].retryable } } };
}

function fromHttpException(exception: HttpException): ErrorResponse {
  const status = exception.getStatus();
  if (status === HTTP_NOT_FOUND) {
    // The contract has no "not found" type: keep the 404 status, report it as invalid input.
    return build('invalid_input', FALLBACK_MESSAGES.not_found, HTTP_NOT_FOUND);
  }
  if (status === HTTP_TOO_MANY_REQUESTS) {
    return build('rate_limited', FALLBACK_MESSAGES.rate_limited);
  }
  if (status >= 400 && status < 500) {
    // Malformed JSON, body too large and other client errors.
    return build('invalid_input', FALLBACK_MESSAGES.invalid_input);
  }
  return build('internal', FALLBACK_MESSAGES.internal);
}

/**
 * Maps any thrown value to the shared error response. Only `AppError`
 * messages reach the client; everything else gets a fixed message, so stack
 * traces, keys and provider messages never leak.
 */
export function toErrorResponse(exception: unknown): ErrorResponse {
  if (exception instanceof AppError) {
    const response = build(exception.type, exception.message);
    if (exception.retryAfter !== undefined) response.body.error.retryAfter = exception.retryAfter;
    if (exception.reason !== undefined) response.body.error.reason = exception.reason;
    return response;
  }
  if (exception instanceof HttpException) {
    return fromHttpException(exception);
  }
  return build('internal', FALLBACK_MESSAGES.internal);
}
