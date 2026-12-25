import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { classifyRateLimit } from './rate-limit-error.js';

const source = 'test:model';
const now = new Date('2026-12-25T10:00:00.000Z');

function readFixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
}

function classify(body: unknown, headers: Record<string, string> = {}) {
  return classifyRateLimit(new Headers(headers), body, source, now);
}

describe('classifyRateLimit', () => {
  describe('quota details in the body (Gemini shape)', () => {
    it('reads a real per-minute 429, with the wait from RetryInfo.retryDelay', () => {
      const body = readFixture('gemini-429-per-minute.json');
      // Keep the expected value tied to the fixture's own field.
      expect(JSON.stringify(body)).toContain('"retryDelay":"4s"');

      expect(classify(body)).toMatchObject({
        name: 'RateLimitError',
        scope: 'minute',
        retryAfter: 4,
      });
    });

    it('reads a per-day 429 (hand-built until a real one occurs)', () => {
      const body = readFixture('gemini-429-per-day.handmade.json');

      expect(classify(body)).toMatchObject({ scope: 'day', retryAfter: undefined });
    });

    it('uses Retry-After when the body gives no delay', () => {
      const body = readFixture('gemini-429-per-day.handmade.json');

      expect(classify(body, { 'retry-after': '60' })).toMatchObject({ retryAfter: 60 });
    });
  });

  it('treats a busy shared upstream pool as a non-retryable ProviderError (OpenRouter)', () => {
    expect(classify(readFixture('openrouter-429-shared-pool.json'))).toMatchObject({
      name: 'ProviderError',
      retryable: false,
    });
  });

  describe('reset headers (hand-built Groq shape)', () => {
    it('is per minute when the exhausted limit resets within the hour', () => {
      const error = classify(
        {},
        {
          'x-ratelimit-remaining-tokens': '0',
          'x-ratelimit-reset-tokens': '7.66s',
          'x-ratelimit-remaining-requests': '50',
          'x-ratelimit-reset-requests': '14m24s',
        },
      );

      expect(error).toMatchObject({ scope: 'minute', retryAfter: 8 });
    });

    it('is per day when the exhausted limit resets more than an hour away', () => {
      const error = classify(
        {},
        { 'x-ratelimit-remaining-requests': '0', 'x-ratelimit-reset-requests': '3h12m' },
      );

      expect(error).toMatchObject({ scope: 'day', retryAfter: 11_520 });
    });

    it('does not take remaining 0 alone as per day: a short reset stays per minute', () => {
      const error = classify(
        {},
        { 'x-ratelimit-remaining-requests': '0', 'x-ratelimit-reset-requests': '30s' },
      );

      expect(error).toMatchObject({ scope: 'minute', retryAfter: 30 });
    });

    it('prefers Retry-After over the reset time for the wait', () => {
      const error = classify(
        {},
        {
          'retry-after': '2',
          'x-ratelimit-remaining-tokens': '0',
          'x-ratelimit-reset-tokens': '7s',
        },
      );

      expect(error).toMatchObject({ scope: 'minute', retryAfter: 2 });
    });

    it('uses the soonest reset when no limit reports 0 left', () => {
      const error = classify(
        {},
        { 'x-ratelimit-reset-tokens': '5s', 'x-ratelimit-reset-requests': '14m' },
      );

      expect(error).toMatchObject({ scope: 'minute', retryAfter: 5 });
    });
  });

  describe('unknown shape', () => {
    it('is per minute, with no wait it does not know', () => {
      expect(classify(undefined)).toMatchObject({ scope: 'minute', retryAfter: undefined });
    });

    it('reads Retry-After given as an HTTP date', () => {
      const error = classify(undefined, { 'retry-after': 'Fri, 25 Dec 2026 10:00:30 GMT' });

      expect(error).toMatchObject({ scope: 'minute', retryAfter: 30 });
    });
  });

  it('never copies body text into the message', () => {
    const body = readFixture('gemini-429-per-minute.json');

    expect(classify(body).message).not.toMatch(/Quota exceeded|googleapis|http/i);
  });
});
