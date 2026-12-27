import { describe, expect, it } from 'vitest';

import { parseRateLimitHeaders } from './rate-limit-headers.js';

const now = new Date('2026-12-25T10:00:00.000Z');

describe('parseRateLimitHeaders', () => {
  it('reads Groq-style headers and turns reset durations into times', () => {
    const headers = new Headers({
      'x-ratelimit-remaining-requests': '97',
      'x-ratelimit-remaining-tokens': '7400',
      'x-ratelimit-reset-requests': '14m24s',
      'x-ratelimit-reset-tokens': '2.1s',
    });

    expect(parseRateLimitHeaders(headers, now)).toEqual({
      remainingRequests: 97,
      remainingTokens: 7400,
      resetRequestsAt: '2026-12-25T10:14:24.000Z',
      resetTokensAt: '2026-12-25T10:00:02.100Z',
    });
  });

  it('understands hours and milliseconds', () => {
    const headers = new Headers({
      'x-ratelimit-reset-requests': '1h2m3s',
      'x-ratelimit-reset-tokens': '120ms',
    });

    expect(parseRateLimitHeaders(headers, now)).toMatchObject({
      resetRequestsAt: '2026-12-25T11:02:03.000Z',
      resetTokensAt: '2026-12-25T10:00:00.120Z',
    });
  });

  it('returns null when there are no rate-limit headers (Gemini)', () => {
    expect(parseRateLimitHeaders(new Headers({ 'content-type': 'application/json' }), now)).toBe(
      null,
    );
  });

  it('ignores values it cannot read instead of guessing', () => {
    const headers = new Headers({
      'x-ratelimit-remaining-requests': '-1',
      'x-ratelimit-remaining-tokens': 'lots',
      'x-ratelimit-reset-requests': '5 minutes',
      'x-ratelimit-reset-tokens': '2sx',
    });

    expect(parseRateLimitHeaders(headers, now)).toBe(null);
  });
});
