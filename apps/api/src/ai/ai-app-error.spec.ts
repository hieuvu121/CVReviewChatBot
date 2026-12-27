import { describe, expect, it } from 'vitest';

import { AppError } from '../common/errors/app-error.js';
import { toAppErrorIfUnavailable } from './ai-app-error.js';
import { AbortedError, AIUnavailableError } from './ai-errors.js';

describe('toAppErrorIfUnavailable', () => {
  it('turns AIUnavailableError into ai_unavailable with its reason and retryAfter', () => {
    const result = toAppErrorIfUnavailable(
      new AIUnavailableError('x', { reason: 'temporarily_unavailable', retryAfter: 30 }),
    );

    expect(result).toBeInstanceOf(AppError);
    expect(result).toMatchObject({
      type: 'ai_unavailable',
      reason: 'temporarily_unavailable',
      retryAfter: 30,
      message: 'The AI is busy right now. Please try again in a minute.',
    });
  });

  it('passes any other error through unchanged', () => {
    const aborted = new AbortedError('client left');

    expect(toAppErrorIfUnavailable(aborted)).toBe(aborted);
  });
});
