import type { AiUnavailableReason } from '@cv-review/shared';

/**
 * Errors every AIProvider throws (DECISIONS.md → AI layer, F4).
 * Messages are for server logs only: provider, model and status, never user content.
 * Differentinate between Ai error and real bug.
 */
export abstract class AIError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** HTTP 429. `minute` may pass after a short wait; `day` will not pass today. */
export class RateLimitError extends AIError {
  readonly scope: 'minute' | 'day';
  /** Seconds to wait, when the provider says. */
  readonly retryAfter?: number;

  constructor(
    message: string,
    options: { scope: 'minute' | 'day'; retryAfter?: number; cause?: unknown },
  ) {
    super(message, options);
    this.scope = options.scope;
    this.retryAfter = options.retryAfter;
  }
}

/** The call took longer than its time limit (F4 4.1). Always worth one retry. */
export class TimeoutError extends AIError {}

/** Any other failure: 5xx, network error, a response in an unexpected format. */
export class ProviderError extends AIError {
  readonly retryable: boolean;

  constructor(message: string, options: { retryable: boolean; cause?: unknown }) {
    super(message, options);
    this.retryable = options.retryable;
  }
}

/** The entry cannot work until the config changes: 404, retired model, 401/403. Never retried. */
export class ProviderConfigError extends AIError {}

/**
 * The caller cancelled the call: the user left, or the whole-request deadline passed.
 * Not a provider failure, so it is never retried and never falls back.
 */
export class AbortedError extends AIError {}

/** Every entry in the chain failed. The services turn it into the `ai_unavailable` error. */
export class AIUnavailableError extends AIError {
  readonly reason: AiUnavailableReason;
  /** Seconds until the earliest known reset, only if actually known. */
  readonly retryAfter?: number;

  constructor(
    message: string,
    options: { reason: AiUnavailableReason; retryAfter?: number; cause?: unknown },
  ) {
    super(message, options);
    this.reason = options.reason;
    this.retryAfter = options.retryAfter;
  }
}
