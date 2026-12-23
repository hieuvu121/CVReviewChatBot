import { describe, expect, it } from 'vitest';

import { rateLimitSchema, usageSchema } from './usage.js';

describe('usageSchema', () => {
  it('accepts token counts', () => {
    const usage = { inputTokens: 1830, outputTokens: 612, totalTokens: 2442 };

    expect(usageSchema.parse(usage)).toEqual(usage);
  });

  it('rejects negative or fractional counts', () => {
    expect(
      usageSchema.safeParse({ inputTokens: -1, outputTokens: 0, totalTokens: 0 }).success,
    ).toBe(false);
    expect(
      usageSchema.safeParse({ inputTokens: 1.5, outputTokens: 0, totalTokens: 0 }).success,
    ).toBe(false);
  });
});

describe('rateLimitSchema', () => {
  it('accepts a partial snapshot with ISO reset times', () => {
    const result = rateLimitSchema.safeParse({
      remainingRequests: 99,
      resetRequestsAt: '2026-12-23T03:00:00.000Z',
    });

    expect(result.success).toBe(true);
  });

  it('rejects a reset time that is not an ISO date-time', () => {
    expect(rateLimitSchema.safeParse({ resetTokensAt: '2.1s' }).success).toBe(false);
  });
});
