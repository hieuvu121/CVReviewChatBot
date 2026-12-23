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

const { review: limits } = LIMITS;

export const reviewPointSchema = z.object({
  title: text(limits.pointTitleMaxChars),
  detail: text(limits.pointDetailMaxChars),
});

export const rewrittenBulletSchema = z.object({
  /** Exactly as in the CV; checked against the CV text by the review validator. */
  original: text(limits.bulletTextMaxChars),
  improved: text(limits.bulletTextMaxChars),
  reason: text(limits.bulletReasonMaxChars),
});

export const reviewSchema = z.object({
  verdict: text(limits.verdictMaxChars),
  strengths: trimmedArray(reviewPointSchema, limits.pointsCount, limits.pointsCount),
  fixes: trimmedArray(reviewPointSchema, limits.pointsCount, limits.pointsCount),
  rewrittenBullets: trimmedArray(
    rewrittenBulletSchema,
    limits.bulletsMinCount,
    limits.bulletsMaxCount,
  ),
  /** Optional and secondary: invalid suggestions are dropped instead of failing the review. */
  suggestedQuestions: trimmedArray(
    text(limits.suggestedQuestionMaxChars),
    1,
    limits.suggestedQuestionsMaxCount,
  )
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
