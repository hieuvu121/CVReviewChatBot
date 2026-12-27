import { AppError } from '../common/errors/app-error.js';
import { AIUnavailableError } from './ai-errors.js';

/** F4 1: what the user reads when every provider failed. */
export const AI_UNAVAILABLE_MESSAGES = {
  quota_exhausted: 'The free AI quota is used up for today. Please try again later.',
  temporarily_unavailable: 'The AI is busy right now. Please try again in a minute.',
} as const;

/** Turns "every provider failed" into the API's `ai_unavailable`; anything else passes through. */
export function toAppErrorIfUnavailable(error: unknown): unknown {
  if (!(error instanceof AIUnavailableError)) return error;
  return new AppError('ai_unavailable', AI_UNAVAILABLE_MESSAGES[error.reason], {
    reason: error.reason,
    retryAfter: error.retryAfter,
    cause: error,
  });
}
