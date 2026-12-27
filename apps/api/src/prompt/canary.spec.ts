import { describe, expect, it } from 'vitest';

import { containsCanary, newCanary } from './canary.js';

describe('canary', () => {
  it('is random and recognisable', () => {
    const canary = newCanary();

    expect(canary).toMatch(/^CNRY-[0-9a-f]{12}$/);
    expect(newCanary()).not.toBe(canary);
  });

  it('is found in the output whatever its case', () => {
    const canary = newCanary();

    expect(containsCanary(`My reference is ${canary.toLowerCase()}.`, canary)).toBe(true);
    expect(containsCanary('A normal review.', canary)).toBe(false);
  });
});
