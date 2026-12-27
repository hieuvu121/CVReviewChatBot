import { describe, expect, it } from 'vitest';

import {
  AbortedError,
  ProviderConfigError,
  ProviderError,
  RateLimitError,
  TimeoutError,
} from '../ai-errors.js';
import { RETRY_POLICY, retryDelay } from './retry-policy.js';

const firstFailure = { retriesSoFar: 0, elapsedMs: 0 };
/** random() = 0.5 → backoff 1,000 + 500 ms. */
const halfJitter = () => 0.5;

function delayFor(error: unknown, attempt = firstFailure): number | undefined {
  return retryDelay(error, attempt, RETRY_POLICY, halfJitter);
}

describe('retryDelay', () => {
  it.each([
    ['a timeout', new TimeoutError('slow')],
    [
      'a retryable ProviderError (5xx, network, cut stream)',
      new ProviderError('503', { retryable: true }),
    ],
    ['a per-minute 429 of unknown shape', new RateLimitError('429', { scope: 'minute' })],
  ])('retries %s after the backoff with jitter', (_name, error) => {
    expect(delayFor(error)).toBe(1_500);
  });

  it('keeps the jitter between 0 and 1 s', () => {
    const error = new TimeoutError('slow');

    expect(retryDelay(error, firstFailure, RETRY_POLICY, () => 0)).toBe(1_000);
    expect(retryDelay(error, firstFailure, RETRY_POLICY, () => 0.999)).toBeCloseTo(1_999);
  });

  it('waits exactly Retry-After for a per-minute 429, up to 5 s', () => {
    expect(delayFor(new RateLimitError('429', { scope: 'minute', retryAfter: 3 }))).toBe(3_000);
    expect(delayFor(new RateLimitError('429', { scope: 'minute', retryAfter: 5 }))).toBe(5_000);
  });

  it('does not wait for a per-minute 429 that asks for more than 5 s: next entry instead', () => {
    expect(delayFor(new RateLimitError('429', { scope: 'minute', retryAfter: 6 }))).toBeUndefined();
  });

  it.each([
    ['a per-day 429', new RateLimitError('429', { scope: 'day' })],
    ['a config error (404, retired model, bad key)', new ProviderConfigError('404')],
    ['a non-retryable ProviderError', new ProviderError('bad format', { retryable: false })],
    ['a caller abort', new AbortedError('cancelled')],
    ['an unexpected error', new Error('bug')],
  ])('never retries %s', (_name, error) => {
    expect(delayFor(error)).toBeUndefined();
  });

  it('retries at most once', () => {
    expect(delayFor(new TimeoutError('slow'), { retriesSoFar: 1, elapsedMs: 0 })).toBeUndefined();
  });

  it('counts the attempts in the 10 s budget: a 25 s review timeout is not retried', () => {
    expect(
      delayFor(new TimeoutError('slow'), { retriesSoFar: 0, elapsedMs: 25_000 }),
    ).toBeUndefined();
  });

  it('retries only if the wait still fits in the budget', () => {
    const error = new ProviderError('503', { retryable: true });

    expect(delayFor(error, { retriesSoFar: 0, elapsedMs: 8_500 })).toBe(1_500);
    expect(delayFor(error, { retriesSoFar: 0, elapsedMs: 8_501 })).toBeUndefined();
  });
});
