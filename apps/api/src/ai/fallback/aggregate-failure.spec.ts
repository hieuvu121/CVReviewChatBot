import { describe, expect, it } from 'vitest';

import { ProviderConfigError, RateLimitError, TimeoutError } from '../ai-errors.js';
import { aggregateFailure } from './aggregate-failure.js';

const perDay = (retryAfter?: number) => new RateLimitError('429', { scope: 'day', retryAfter });
const perMinute = (retryAfter?: number) =>
  new RateLimitError('429', { scope: 'minute', retryAfter });

describe('aggregateFailure', () => {
  it('says quota_exhausted with the earliest reset when every entry hit its daily cap', () => {
    const error = aggregateFailure([perDay(7_200), perDay(3_600)]);

    expect(error.reason).toBe('quota_exhausted');
    expect(error.retryAfter).toBe(3_600);
  });

  it('says temporarily_unavailable when any entry failed for another reason', () => {
    const error = aggregateFailure([perDay(3_600), perMinute(30)]);

    expect(error.reason).toBe('temporarily_unavailable');
    expect(error.retryAfter).toBe(30);
  });

  it('gives no retryAfter when one entry has no known reset', () => {
    const error = aggregateFailure([perDay(3_600), perDay()]);

    expect(error.reason).toBe('quota_exhausted');
    expect(error.retryAfter).toBeUndefined();
  });

  it('gives no retryAfter for timeouts and config errors', () => {
    const error = aggregateFailure([new TimeoutError('slow'), new ProviderConfigError('404')]);

    expect(error.reason).toBe('temporarily_unavailable');
    expect(error.retryAfter).toBeUndefined();
  });

  it('keeps every entry error as the cause', () => {
    const failures = [perMinute(), new TimeoutError('slow')];

    expect(aggregateFailure(failures).cause).toEqual(failures);
  });
});
