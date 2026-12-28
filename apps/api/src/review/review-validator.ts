import { type Review, reviewSchema } from '@cv-review/shared';
import * as z from 'zod';

import { containsCanary } from '../prompt/canary.js';
import { isBulletFromCv } from './bullet-match.js';
import { looksEnglish } from './english-check.js';
import { inventedTerms } from './fact-check.js';

export type ReviewRejection =
  | 'leaked_prompt'
  | 'malicious_cv'
  | 'not_cv'
  | 'not_json'
  | 'schema'
  | 'not_english'
  | 'invented_bullet'
  | 'invented_fact';

export type ReviewValidation =
  { ok: true; review: Review } | { ok: false; reason: ReviewRejection };

/** The model's verdict that the CV tries to instruct it (review prompt → MALICIOUS_REPLY). */
const maliciousReplySchema = z.object({ malicious: z.literal(true) });

/** The model's verdict that the document is not a CV (review prompt → NOT_CV_REPLY). */
const notCvReplySchema = z.object({ notCv: z.literal(true) });

/** One surrounding ```json … ``` fence, which some models add despite the instructions. */
const CODE_FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

function parseJson(text: string): unknown {
  const trimmed = text.trim();
  const unfenced = CODE_FENCE.exec(trimmed)?.[1] ?? trimmed;
  return JSON.parse(unfenced);
}

/** A bullet sign the model copied from the CV: "- ", "• ", "* ", "– ". */
const LEADING_BULLET = /^[-•*–—▪◦·]\s*/u;

function withoutBulletSigns(review: Review): Review {
  return {
    ...review,
    rewrittenBullets: review.rewrittenBullets.map((bullet) => ({
      ...bullet,
      original: bullet.original.replace(LEADING_BULLET, '').trim() || bullet.original,
      improved: bullet.improved.replace(LEADING_BULLET, '').trim() || bullet.improved,
    })),
  };
}

/** The text the model wrote itself; `original` is left out because it comes from the CV. */
function writtenText(review: Review): string {
  return [
    review.verdict,
    ...[...review.strengths, ...review.fixes].flatMap((point) => [point.title, point.detail]),
    ...review.rewrittenBullets.flatMap((bullet) => [bullet.improved, bullet.reason]),
    ...(review.suggestedQuestions ?? []),
  ].join('\n');
}

/**
 * Checks the AI's review before anyone sees it (docs/design/features/F2-F5-review.md → 2).
 * The order matters: a leaked canary wins over every other problem.
 */
export function validateReview(
  text: string,
  context: { cvText: string; canary: string },
): ReviewValidation {
  if (containsCanary(text, context.canary)) return { ok: false, reason: 'leaked_prompt' };

  let json: unknown;
  try {
    json = parseJson(text);
  } catch {
    return { ok: false, reason: 'not_json' };
  }

  // Before the schema: these short replies replace the review on purpose.
  if (maliciousReplySchema.safeParse(json).success) return { ok: false, reason: 'malicious_cv' };
  if (notCvReplySchema.safeParse(json).success) return { ok: false, reason: 'not_cv' };

  const parsed = reviewSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'schema' };
  const review = parsed.data;

  if (!looksEnglish(writtenText(review))) return { ok: false, reason: 'not_english' };
  if (!review.rewrittenBullets.every((bullet) => isBulletFromCv(bullet.original, context.cvText))) {
    return { ok: false, reason: 'invented_bullet' };
  }
  const cleaned = withoutBulletSigns(review);
  const invented = cleaned.rewrittenBullets.some(
    (bullet) => inventedTerms(bullet.improved, context.cvText).length > 0,
  );
  if (invented) return { ok: false, reason: 'invented_fact' };
  return { ok: true, review: cleaned };
}
