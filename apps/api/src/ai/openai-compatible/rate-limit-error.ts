import * as z from 'zod';

import { type AIError, ProviderError, RateLimitError } from '../ai-errors.js';
import { parseDuration } from './rate-limit-headers.js';

/** A limit that resets later than this is treated as the daily quota (F4 4.4). */
const DAY_SCOPE_AFTER_SECONDS = 60 * 60;

const quotaFailureSchema = z.object({
  '@type': z.string().endsWith('google.rpc.QuotaFailure'),
  violations: z.array(z.object({ quotaId: z.string() })),
});
const retryInfoSchema = z.object({
  '@type': z.string().endsWith('google.rpc.RetryInfo'),
  retryDelay: z.string(),
});
const errorWithDetailsSchema = z.object({ error: z.object({ details: z.array(z.unknown()) }) });
const sharedPoolSchema = z.object({
  error: z.object({
    metadata: z.object({ limit_source: z.literal('upstream_provider_shared_pool') }),
  }),
});

/**
 * Turns a 429 into a typed error by the shape of the response, never by provider name:
 * 1. a shared upstream pool is busy → ProviderError, not retried (F4 4.4)
 * 2. quota details in the body (`QuotaFailure.quotaId`) → per day or per minute
 * 3. reset headers for the exhausted limit → per day if the reset is over an hour away
 * 4. anything else → per minute, so it is retried once (F4 4.4)
 * Messages hold no body text: they go to the logs.
 */
export function classifyRateLimit(
  headers: Headers,
  body: unknown,
  source: string,
  now: Date,
): AIError {
  // Gemini wraps the error object in an array.
  const errorBody: unknown = Array.isArray(body) ? body[0] : body;
  const headerRetryAfter = parseRetryAfter(headers.get('retry-after'), now);

  if (sharedPoolSchema.safeParse(errorBody).success) {
    return new ProviderError(`${source} 429: shared upstream pool busy`, { retryable: false });
  }

  const quota = readQuotaDetails(errorBody);
  if (quota) {
    return new RateLimitError(`${source} 429: ${quota.scope} quota (quota details)`, {
      scope: quota.scope,
      retryAfter: quota.retryAfter ?? headerRetryAfter,
    });
  }

  const resetSeconds = secondsUntilReset(headers);
  if (resetSeconds !== undefined) {
    const scope = resetSeconds > DAY_SCOPE_AFTER_SECONDS ? 'day' : 'minute';
    return new RateLimitError(`${source} 429: ${scope} limit (reset headers)`, {
      scope,
      retryAfter: headerRetryAfter ?? resetSeconds,
    });
  }

  return new RateLimitError(`${source} 429: unknown shape, treated as per minute`, {
    scope: 'minute',
    retryAfter: headerRetryAfter,
  });
}

function readQuotaDetails(
  errorBody: unknown,
): { scope: 'minute' | 'day'; retryAfter?: number } | undefined {
  const parsed = errorWithDetailsSchema.safeParse(errorBody);
  if (!parsed.success) {
    return undefined;
  }
  const details = parsed.data.error.details;
  const quotaIds = details.flatMap((detail) => {
    const failure = quotaFailureSchema.safeParse(detail);
    return failure.success ? failure.data.violations.map((violation) => violation.quotaId) : [];
  });
  if (quotaIds.length === 0) {
    return undefined;
  }
  const retryDelay = details
    .map((detail) => retryInfoSchema.safeParse(detail))
    .find((retryInfo) => retryInfo.success)?.data?.retryDelay;

  return {
    scope: quotaIds.some((quotaId) => quotaId.includes('PerDay')) ? 'day' : 'minute',
    retryAfter: retryDelay === undefined ? undefined : toWholeSeconds(parseDuration(retryDelay)),
  };
}

/**
 * Seconds until the exhausted limit resets: the limits whose `remaining` is 0, or, when
 * none is reported as 0, the soonest reset (a too-large request on a per-minute limit).
 */
function secondsUntilReset(headers: Headers): number | undefined {
  const limits = ['requests', 'tokens'].map((kind) => ({
    remaining: headers.get(`x-ratelimit-remaining-${kind}`),
    resetMs: parseDuration(headers.get(`x-ratelimit-reset-${kind}`) ?? ''),
  }));
  const known = limits.filter((limit) => limit.resetMs !== undefined);
  const exhausted = known.filter((limit) => limit.remaining === '0');
  const resets = (exhausted.length > 0 ? exhausted : known).map((limit) => limit.resetMs ?? 0);
  if (resets.length === 0) {
    return undefined;
  }
  return toWholeSeconds(exhausted.length > 0 ? Math.max(...resets) : Math.min(...resets));
}

/** `Retry-After` is either whole seconds or an HTTP date. */
function parseRetryAfter(value: string | null, now: Date): number | undefined {
  if (value === null) {
    return undefined;
  }
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : toWholeSeconds(Math.max(0, date - now.getTime()));
}

function toWholeSeconds(milliseconds: number | undefined): number | undefined {
  return milliseconds === undefined ? undefined : Math.ceil(milliseconds / 1000);
}
