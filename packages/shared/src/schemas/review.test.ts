import { describe, expect, it } from 'vitest';

import { buildReviewInput } from './review.fixture.js';
import { reviewRequestSchema, reviewResponseSchema, reviewSchema } from './review.js';

describe('reviewSchema', () => {
  it('accepts a complete review', () => {
    expect(reviewSchema.safeParse(buildReviewInput()).success).toBe(true);
  });

  it('trims whitespace around every string', () => {
    const input = buildReviewInput();
    input.verdict = '  Strong CV.  ';
    input.strengths[0] = { title: ' Stack ', detail: ' React and NestJS. ' };

    const review = reviewSchema.parse(input);

    expect(review.verdict).toBe('Strong CV.');
    expect(review.strengths[0]).toEqual({ title: 'Stack', detail: 'React and NestJS.' });
  });

  it('fails when fewer than 3 strengths or fixes are returned', () => {
    const input = buildReviewInput();
    input.fixes.pop();

    expect(reviewSchema.safeParse(input).success).toBe(false);
  });

  it('keeps only the first 3 strengths when the AI returns more', () => {
    const input = buildReviewInput();
    input.strengths.push({ title: 'Extra', detail: 'A fourth strength.' });

    const review = reviewSchema.parse(input);

    expect(review.strengths).toHaveLength(3);
    expect(review.strengths.map((point) => point.title)).not.toContain('Extra');
  });

  it('needs at least 2 rewritten bullets and keeps at most 3', () => {
    const tooFew = buildReviewInput();
    tooFew.rewrittenBullets = tooFew.rewrittenBullets.slice(0, 1);
    expect(reviewSchema.safeParse(tooFew).success).toBe(false);

    const tooMany = buildReviewInput();
    const extra = { original: 'Did tasks', improved: 'Shipped features', reason: 'Clearer.' };
    tooMany.rewrittenBullets.push(extra, extra);
    expect(reviewSchema.parse(tooMany).rewrittenBullets).toHaveLength(3);
  });

  it('fails when a field is missing or too long', () => {
    const missing: Record<string, unknown> = buildReviewInput();
    delete missing.verdict;
    expect(reviewSchema.safeParse(missing).success).toBe(false);

    const tooLong = buildReviewInput();
    tooLong.strengths[1] = { title: 'x'.repeat(61), detail: 'Too long a title.' };
    expect(reviewSchema.safeParse(tooLong).success).toBe(false);
  });

  it('fails when a string is empty after trimming', () => {
    const input = buildReviewInput();
    input.verdict = '   ';

    expect(reviewSchema.safeParse(input).success).toBe(false);
  });

  it('accepts a review without suggested questions', () => {
    const input: Record<string, unknown> = buildReviewInput();
    delete input.suggestedQuestions;

    expect(reviewSchema.parse(input).suggestedQuestions).toBeUndefined();
  });

  it('drops invalid suggested questions instead of failing the review', () => {
    const input = buildReviewInput();
    input.suggestedQuestions = ['x'.repeat(81)];

    const result = reviewSchema.safeParse(input);

    expect(result.success).toBe(true);
    expect(result.data?.suggestedQuestions).toBeUndefined();
  });

  it('keeps at most 3 suggested questions', () => {
    const input = buildReviewInput();
    input.suggestedQuestions = ['One?', 'Two?', 'Three?', 'Four?'];

    expect(reviewSchema.parse(input).suggestedQuestions).toEqual(['One?', 'Two?', 'Three?']);
  });
});

describe('reviewRequestSchema', () => {
  it('rejects an empty or over-long CV text', () => {
    expect(reviewRequestSchema.safeParse({ cvText: '  ' }).success).toBe(false);
    expect(reviewRequestSchema.safeParse({ cvText: 'x'.repeat(12_001) }).success).toBe(false);
  });
});

describe('reviewResponseSchema', () => {
  it('accepts a review with meta, where usage and rate limit may be null', () => {
    const result = reviewResponseSchema.safeParse({
      review: buildReviewInput(),
      meta: { provider: 'gemini', model: 'gemini-3.5-flash-lite', usage: null, rateLimit: null },
    });

    expect(result.success).toBe(true);
  });
});
