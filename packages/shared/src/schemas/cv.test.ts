import { describe, expect, it } from 'vitest';

import { cvExtractResponseSchema } from './cv.js';

const validResponse = {
  fileName: 'jane-doe.pdf',
  sizeBytes: 245_760,
  pageCount: 2,
  cvText: 'Jane Doe — Frontend developer',
  charCount: 6_830,
  truncated: false,
  likelyNonEnglish: false,
};

describe('cvExtractResponseSchema', () => {
  it('accepts a complete extract response', () => {
    expect(cvExtractResponseSchema.safeParse(validResponse).success).toBe(true);
  });

  it('rejects CV text longer than the maximum', () => {
    const result = cvExtractResponseSchema.safeParse({
      ...validResponse,
      cvText: 'x'.repeat(12_001),
    });

    expect(result.success).toBe(false);
  });

  it('rejects a response without the language flag', () => {
    const withoutFlag: Record<string, unknown> = { ...validResponse };
    delete withoutFlag.likelyNonEnglish;

    expect(cvExtractResponseSchema.safeParse(withoutFlag).success).toBe(false);
  });
});
