import { ProviderError, RateLimitError, TimeoutError } from '../ai-errors.js';

/** Retries within one chain entry (F4 4.2 and 4.3). Every attempt spends daily quota. */
export interface RetryPolicy {
  maxRetries: number;
  /** Fixed wait before a retry… */
  backoffMs: number;
  /** …plus a random 0–jitterMs, so parallel users do not retry together. */
  jitterMs: number;
  /** A per-minute 429 asking for a longer wait is not retried: the next entry is faster. */
  maxRetryAfterWaitMs: number;
  /** Time for this entry, counted from its first attempt and including the attempts themselves. */
  budgetMs: number;
}

export const RETRY_POLICY: RetryPolicy = {
  maxRetries: 1,
  backoffMs: 1_000,
  /** Random extra wait, so users who failed together do not retry together. */
  jitterMs: 1_000,
  maxRetryAfterWaitMs: 5_000,
  budgetMs: 10_000,
};

/**
 * How long to wait before retrying after `error`, or undefined to stop retrying this entry.
 * A retry happens only if the wait still fits in the budget.
 */
export function retryDelay(
  error: unknown,
  attempt: { retriesSoFar: number; elapsedMs: number },
  policy: RetryPolicy = RETRY_POLICY,
  random: () => number = Math.random,
): number | undefined {
  if (attempt.retriesSoFar >= policy.maxRetries) {
    return undefined;
  }
  const wait = waitFor(error, policy, random);
  if (wait === undefined || attempt.elapsedMs + wait > policy.budgetMs) {
    return undefined;
  }
  return wait;
}

function waitFor(error: unknown, policy: RetryPolicy, random: () => number): number | undefined {
  const backoff = policy.backoffMs + random() * policy.jitterMs;

  if (error instanceof RateLimitError) {
    if (error.scope === 'day') {
      return undefined;
    }
    if (error.retryAfter === undefined) {
      // Unknown 429 shape: retry once like a per-minute limit (F4 4.4).
      return backoff;
    }
    const retryAfterMs = error.retryAfter * 1_000;
    return retryAfterMs <= policy.maxRetryAfterWaitMs ? retryAfterMs : undefined;
  }
  if (error instanceof TimeoutError) {
    return backoff;
  }
  if (error instanceof ProviderError && error.retryable) {
    return backoff;
  }
  // Per-day 429, ProviderConfigError, non-retryable ProviderError, AbortedError, bugs.
  return undefined;
}
