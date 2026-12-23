import type { AiUnavailableReason, ErrorType } from '@cv-review/shared';

interface AppErrorOptions {
  /** Seconds until a retry may succeed, when known. */
  retryAfter?: number;
  /** Only for `ai_unavailable`. */
  reason?: AiUnavailableReason;
  /** The original error, for server logs only; never sent to the client. */
  cause?: unknown;
}

/**
 * An expected failure with a type from the API contract. Services throw it;
 * the exception filter turns it into the shared error response.
 * `message` is shown to the user, so keep it plain and free of internal details.
 */
export class AppError extends Error {
  readonly type: ErrorType;
  readonly retryAfter?: number;
  readonly reason?: AiUnavailableReason;

  constructor(type: ErrorType, message: string, options: AppErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = 'AppError';
    this.type = type;
    this.retryAfter = options.retryAfter;
    this.reason = options.reason;
  }
}
