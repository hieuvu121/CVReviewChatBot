import type { RateLimit } from '@cv-review/shared';

const DURATION_PART = /(\d+(?:\.\d+)?)(ms|h|m|s)/g;
const MILLISECONDS_PER_UNIT = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 } as const;

/**
 * Reads the `x-ratelimit-*` headers some providers send (Groq; Gemini sends none).
 * Returns null when there are none, so callers never guess.
 */
export function parseRateLimitHeaders(headers: Headers, now: Date): RateLimit | null {
  const rateLimit: RateLimit = {
    remainingRequests: parseCount(headers.get('x-ratelimit-remaining-requests')),
    remainingTokens: parseCount(headers.get('x-ratelimit-remaining-tokens')),
    resetRequestsAt: parseResetTime(headers.get('x-ratelimit-reset-requests'), now),
    resetTokensAt: parseResetTime(headers.get('x-ratelimit-reset-tokens'), now),
  };
  const hasAnyValue = Object.values(rateLimit).some((value) => value !== undefined);
  return hasAnyValue ? rateLimit : null;
}

function parseCount(value: string | null): number | undefined {
  return value !== null && /^\d+$/.test(value) ? Number(value) : undefined;
}

/** "14m24s", "2.1s" or "120ms" from now, as an ISO time. */
function parseResetTime(value: string | null, now: Date): string | undefined {
  const milliseconds = value === null ? undefined : parseDuration(value);
  return milliseconds === undefined
    ? undefined
    : new Date(now.getTime() + milliseconds).toISOString();
}

/** A duration such as "14m24s", "2.1s" or "120ms", in milliseconds; undefined if unreadable. */
export function parseDuration(value: string): number | undefined {
  const parts = [...value.matchAll(DURATION_PART)];
  const coversWholeValue = parts.map((part) => part[0]).join('') === value;
  if (parts.length === 0 || !coversWholeValue) {
    return undefined;
  }
  return parts.reduce((total, [, amount, unit]) => {
    return (
      total + Number(amount) * MILLISECONDS_PER_UNIT[unit as keyof typeof MILLISECONDS_PER_UNIT]
    );
  }, 0);
}
