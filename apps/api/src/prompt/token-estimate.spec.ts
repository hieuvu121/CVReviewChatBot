import { describe, expect, it } from 'vitest';

import { estimateTokens } from './token-estimate.js';

describe('estimateTokens', () => {
  it('is zero for empty text', () => {
    expect(estimateTokens('')).toBe(0);
  });

  it('counts about 4 characters per token, plus 10%, rounded up', () => {
    expect(estimateTokens('x'.repeat(400))).toBe(110);
    expect(estimateTokens('abc')).toBe(1);
  });
});
