import * as z from 'zod';

import { usageSchema, rateLimitSchema } from './usage.js';
import { LIMITS } from './limits.js';

/**
 * The structured first review (docs/design/DECISIONS.md → "Review schema").
 * Missing items or fields fail validation (the server retries the AI call);
 * extra items are trimmed to the maximum; strings are trimmed.
 */

/** Keeps the first `max` items, so an AI that returns too many does not fail the review. */
function trimmedArray<T extends z.ZodType>(item: T, min: number, max: number) {
  return z
    .array(item)
    .min(min)
    .transform((items) => items.slice(0, max));
}

const text = (maxChars: number) => z.string().trim().min(1).max(maxChars);

export const reviewPointSchema = z.object({
  title: text(60),
  detail: text(200),
});

export const rewrittenBulletSchema = z.object({
  /** Exactly as in the CV; checked against the CV text by the review validator. */
  original: text(300),
  improved: text(300),
  reason: text(200),
});

export const reviewSchema = z.object({
  verdict: text(400),
  strengths: trimmedArray(reviewPointSchema, 3, 3),
  fixes: trimmedArray(reviewPointSchema, 3, 3),
  rewrittenBullets: trimmedArray(rewrittenBulletSchema, 2, 3),
  /** Optional and secondary: invalid suggestions are dropped instead of failing the review. */
  suggestedQuestions: trimmedArray(text(80), 1, 3)
    .optional()
    .catch(() => undefined),
});

export const reviewRequestSchema = z.object({
  cvText: text(LIMITS.cvTextMaxChars),
});

export const aiMetaSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  usage: usageSchema.nullable(),
  rateLimit: rateLimitSchema.nullable(),
});

export const reviewResponseSchema = z.object({
  review: reviewSchema,
  meta: aiMetaSchema,
});

export type ReviewPoint = z.infer<typeof reviewPointSchema>;
export type RewrittenBullet = z.infer<typeof rewrittenBulletSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type ReviewRequest = z.infer<typeof reviewRequestSchema>;
export type AiMeta = z.infer<typeof aiMetaSchema>;
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;
