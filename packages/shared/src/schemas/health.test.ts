import { describe, expect, it } from 'vitest';

import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts { status: "ok" }', () => {
    const result = healthResponseSchema.safeParse({ status: 'ok' });

    expect(result.success).toBe(true);
  });

  it('rejects any other status', () => {
    const result = healthResponseSchema.safeParse({ status: 'down' });

    expect(result.success).toBe(false);
  });

  it('rejects a missing status', () => {
    const result = healthResponseSchema.safeParse({});

    expect(result.success).toBe(false);
  });
});
