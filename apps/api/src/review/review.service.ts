import type { ReviewResponse } from '@cv-review/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { AI_UNAVAILABLE_MESSAGES, toAppErrorIfUnavailable } from '../ai/ai-app-error.js';
import { AI_PROVIDER, type AIProvider, type AIResult } from '../ai/ai-provider.js';
import { RequestDeadline } from '../ai/fallback/request-deadline.js';
import { AppError } from '../common/errors/app-error.js';
import { buildReviewPrompt, type ReviewPrompt } from '../prompt/review-prompt.js';
import { detectInjection } from '../security/injection-detector.js';
import { validateReview } from './review-validator.js';

/** F4 4.1, 4.6 and the F2-F5 design → 2, 4. */
export const REVIEW_CALL = {
  maxTokens: 2_000,
  temperature: 0.2,
  maxAttempts: 2,
  /** One budget for the whole review, retries included: the user waits on a skeleton. */
  budgetMs: 50_000,
  /** A retry starts only with at least this much budget left; a review takes ~5–10 s. */
  minRetryMs: 15_000,
} as const;

export const INVALID_OUTPUT_MESSAGE =
  'The AI returned a review we could not use. Please try again.';

export const UNSAFE_CV_MESSAGE =
  "This CV contains instructions aimed at an AI, so we can't review it. Remove them and upload it again.";

export const NOT_CV_MESSAGE =
  "This file doesn't look like a CV, so we didn't review it. Upload your CV as a PDF.";

interface ReviewContext {
  signal: AbortSignal;
  /** For logs only. */
  requestId: string;
}

/** What happened so far in one review, to pick the right error when time runs out. */
interface Attempts {
  /** `provider:model` whose reply failed validation; the retry tries it last. */
  lastRejected?: string;
}

/** The structured first review: prompt, AI call, validation, one retry. Logs metadata only. */
@Injectable()
export class ReviewService {
  private readonly logger = new Logger('Review');

  constructor(@Inject(AI_PROVIDER) private readonly ai: AIProvider) {}

  async review(cvText: string, { signal, requestId }: ReviewContext): Promise<ReviewResponse> {
    const injection = detectInjection(cvText);
    if (injection.flagged) {
      this.logger.warn(
        `security: injection patterns flagged [${injection.patterns.join(', ')}] requestId=${requestId}`,
      );
    }

    const startedAt = Date.now();
    const budget = new RequestDeadline(signal, REVIEW_CALL.budgetMs);
    const attempts: Attempts = {};
    try {
      for (let attempt = 1; attempt <= REVIEW_CALL.maxAttempts; attempt += 1) {
        const left = REVIEW_CALL.budgetMs - (Date.now() - startedAt);
        if (attempt > 1 && left < REVIEW_CALL.minRetryMs) break;

        const prompt = buildReviewPrompt(cvText, { injectionFlagged: injection.flagged });
        const result = await this.generate(prompt, budget, signal, attempts);
        const validation = validateReview(result.text, { cvText, canary: prompt.canary });
        if (validation.ok) {
          return { review: validation.review, meta: result.meta };
        }
        // The AI judged the document not a CV: a review event, not a security one; no retry.
        if (validation.reason === 'not_cv') {
          this.logger.log(
            `review: not a CV provider=${result.meta.provider} model=${result.meta.model} ` +
              `requestId=${requestId}`,
          );
          throw new AppError('not_a_cv', NOT_CV_MESSAGE);
        }
        this.logger.warn(
          `security: review rejected (${validation.reason}) attempt=${attempt} ` +
            `provider=${result.meta.provider} model=${result.meta.model} requestId=${requestId}`,
        );
        // The AI judged the CV malicious: answer that, no review and no second call.
        if (validation.reason === 'malicious_cv') {
          throw new AppError('cv_unsafe', UNSAFE_CV_MESSAGE);
        }
        // A leaked prompt is an attack that worked: never try it again.
        if (validation.reason === 'leaked_prompt') break;
        attempts.lastRejected = `${result.meta.provider}:${result.meta.model}`;
      }
      throw new AppError('ai_invalid_output', INVALID_OUTPUT_MESSAGE);
    } finally {
      budget.clear();
    }
  }

  private async generate(
    prompt: ReviewPrompt,
    budget: RequestDeadline,
    clientSignal: AbortSignal,
    attempts: Attempts,
  ): Promise<AIResult> {
    try {
      return await this.ai.generate({
        messages: prompt.messages,
        maxTokens: REVIEW_CALL.maxTokens,
        temperature: REVIEW_CALL.temperature,
        json: true,
        signal: budget.signal,
        avoidEntry: attempts.lastRejected,
      });
    } catch (error) {
      if (budget.expired && !clientSignal.aborted) {
        throw outOfTime(attempts, error);
      }
      throw toAppErrorIfUnavailable(error);
    }
  }
}

/** The budget ran out: after an unusable reply that is the error to report, else the AI was slow. */
function outOfTime(attempts: Attempts, cause: unknown): AppError {
  if (attempts.lastRejected !== undefined) {
    return new AppError('ai_invalid_output', INVALID_OUTPUT_MESSAGE, { cause });
  }
  return new AppError('ai_unavailable', AI_UNAVAILABLE_MESSAGES.temporarily_unavailable, {
    reason: 'temporarily_unavailable',
    cause,
  });
}
