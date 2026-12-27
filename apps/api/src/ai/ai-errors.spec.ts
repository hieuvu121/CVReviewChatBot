import { describe, expect, it } from 'vitest';

import {
  AbortedError,
  AIError,
  AIUnavailableError,
  ProviderConfigError,
  ProviderError,
  RateLimitError,
  TimeoutError,
} from './ai-errors.js';

describe('AI errors', () => {
  it('share one base class and keep their own name', () => {
    const errors = [
      new RateLimitError('429', { scope: 'day' }),
      new TimeoutError('timeout'),
      new ProviderError('500', { retryable: true }),
      new ProviderConfigError('404'),
      new AbortedError('cancelled'),
      new AIUnavailableError('all failed', { reason: 'temporarily_unavailable' }),
    ];

    for (const error of errors) {
      expect(error).toBeInstanceOf(AIError);
      expect(error).toBeInstanceOf(Error);
    }
    expect(errors.map((error) => error.name)).toEqual([
      'RateLimitError',
      'TimeoutError',
      'ProviderError',
      'ProviderConfigError',
      'AbortedError',
      'AIUnavailableError',
    ]);
  });

  it('carry the details the fallback logic needs', () => {
    const cause = new Error('raw');
    const rateLimit = new RateLimitError('429', { scope: 'minute', retryAfter: 4, cause });
    const unavailable = new AIUnavailableError('all failed', {
      reason: 'quota_exhausted',
      retryAfter: 3600,
    });

    expect(rateLimit).toMatchObject({ scope: 'minute', retryAfter: 4, cause });
    expect(new ProviderError('bad format', { retryable: false }).retryable).toBe(false);
    expect(unavailable).toMatchObject({ reason: 'quota_exhausted', retryAfter: 3600 });
  });
});
