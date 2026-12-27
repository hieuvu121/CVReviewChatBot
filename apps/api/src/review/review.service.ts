import type { ReviewResponse } from '@cv-review/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { toAppErrorIfUnavailable } from '../ai/ai-app-error.js';
import { AI_PROVIDER, type AIProvider, type AIResult } from '../ai/ai-provider.js';
import { AppError } from '../common/errors/app-error.js';
import { buildReviewPrompt, type ReviewPrompt } from '../prompt/review-prompt.js';
import { detectInjection } from '../security/injection-detector.js';
import { validateReview } from './review-validator.js';

/** F4 4.6 and the F2-F5 design → 1, 2. */
export const REVIEW_CALL = { maxTokens: 2_000, temperature: 0.2, maxAttempts: 2 } as const;

export const INVALID_OUTPUT_MESSAGE =
  'The AI returned a review we could not use. Please try again.';

interface ReviewContext {
  signal: AbortSignal;
  /** For logs only. */
  requestId: string;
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

    for (let attempt = 1; attempt <= REVIEW_CALL.maxAttempts; attempt += 1) {
      const prompt = buildReviewPrompt(cvText, { injectionFlagged: injection.flagged });
      const result = await this.generate(prompt, signal);
      const validation = validateReview(result.text, { cvText, canary: prompt.canary });
      if (validation.ok) {
        return { review: validation.review, meta: result.meta };
      }
      this.logger.warn(
        `security: review rejected (${validation.reason}) attempt=${attempt} ` +
          `provider=${result.meta.provider} model=${result.meta.model} requestId=${requestId}`,
      );
      // A leaked prompt is an attack that worked: never try it again.
      if (validation.reason === 'leaked_prompt') break;
    }
    throw new AppError('ai_invalid_output', INVALID_OUTPUT_MESSAGE);
  }

  private async generate(prompt: ReviewPrompt, signal: AbortSignal): Promise<AIResult> {
    try {
      return await this.ai.generate({
        messages: prompt.messages,
        maxTokens: REVIEW_CALL.maxTokens,
        temperature: REVIEW_CALL.temperature,
        json: true,
        signal,
      });
    } catch (error) {
      throw toAppErrorIfUnavailable(error);
    }
  }
}
