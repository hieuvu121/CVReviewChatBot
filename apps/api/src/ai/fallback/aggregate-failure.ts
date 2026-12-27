import { type AIError, AIUnavailableError, RateLimitError } from '../ai-errors.js';

/** The one error thrown when every chain entry failed (F4 1). */
export function aggregateFailure(failures: AIError[]): AIUnavailableError {
  const allPerDay = failures.every(
    (error) => error instanceof RateLimitError && error.scope === 'day',
  );
  const waits = failures.map((error) =>
    error instanceof RateLimitError ? error.retryAfter : undefined,
  );
  // Only a promise we can keep: an entry with no known reset might come back sooner.
  const retryAfter = waits.every((wait): wait is number => wait !== undefined)
    ? Math.min(...waits)
    : undefined;

  return new AIUnavailableError(`all ${failures.length} AI chain entries failed`, {
    reason: allPerDay ? 'quota_exhausted' : 'temporarily_unavailable',
    retryAfter,
    cause: failures,
  });
}
