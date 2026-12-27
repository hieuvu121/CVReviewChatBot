import { describe, expect, it } from 'vitest';

import { retryHint } from '../retry-hint';

const error = (retryAfter?: number) => ({
  type: 'ai_unavailable' as const,
  message: 'x',
  retryable: true,
  retryAfter,
});

describe('retryHint', () => {
  it.each([
    [undefined, undefined],
    [30, undefined],
    [60, 'You can try again in about 1 minute.'],
    [150, 'You can try again in about 3 minutes.'],
    [3_600, 'You can try again in about 1 hour.'],
    [7_000, 'You can try again in about 2 hours.'],
  ])('retryAfter %s → %s', (seconds, hint) => {
    expect(retryHint(error(seconds))).toBe(hint);
  });
});
