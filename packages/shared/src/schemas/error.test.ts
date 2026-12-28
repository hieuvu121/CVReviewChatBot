import { describe, expect, it } from 'vitest';

import { ERROR_TYPES, apiErrorSchema, errorResponseSchema, errorTypeSchema } from './error.js';

describe('ERROR_TYPES', () => {
  it('lists the eleven error types from the API contract', () => {
    expect(Object.keys(ERROR_TYPES)).toEqual([
      'invalid_input',
      'unsupported_file',
      'file_too_large',
      'pdf_unreadable',
      'pdf_no_text',
      'cv_too_short',
      'cv_unsafe',
      'not_a_cv',
      'rate_limited',
      'ai_unavailable',
      'ai_invalid_output',
      'internal',
    ]);
  });

  it('marks input and file errors as not retryable', () => {
    expect(ERROR_TYPES.invalid_input).toEqual({ httpStatus: 400, retryable: false });
    expect(ERROR_TYPES.pdf_no_text).toEqual({ httpStatus: 422, retryable: false });
    expect(ERROR_TYPES.cv_unsafe).toEqual({ httpStatus: 422, retryable: false });
    expect(ERROR_TYPES.not_a_cv).toEqual({ httpStatus: 422, retryable: false });
  });

  it('marks AI and server errors as retryable', () => {
    expect(ERROR_TYPES.ai_unavailable).toEqual({ httpStatus: 503, retryable: true });
    expect(ERROR_TYPES.ai_invalid_output).toEqual({ httpStatus: 502, retryable: true });
    expect(ERROR_TYPES.internal).toEqual({ httpStatus: 500, retryable: true });
  });
});

describe('errorTypeSchema', () => {
  it('rejects a type that is not in the contract', () => {
    expect(errorTypeSchema.safeParse('timeout').success).toBe(false);
  });
});

describe('apiErrorSchema', () => {
  const minimalError = {
    type: 'pdf_no_text',
    message: 'This PDF has no selectable text.',
    retryable: false,
  };

  it('accepts an error without the optional fields', () => {
    expect(apiErrorSchema.safeParse(minimalError).success).toBe(true);
  });

  it('accepts an AI error with retryAfter and reason', () => {
    const result = apiErrorSchema.safeParse({
      type: 'ai_unavailable',
      message: 'The free AI quota is used up for today.',
      retryable: true,
      retryAfter: 3600,
      reason: 'quota_exhausted',
    });

    expect(result.success).toBe(true);
  });

  it('rejects an empty message', () => {
    expect(apiErrorSchema.safeParse({ ...minimalError, message: '' }).success).toBe(false);
  });

  it('rejects a negative or fractional retryAfter', () => {
    expect(apiErrorSchema.safeParse({ ...minimalError, retryAfter: -1 }).success).toBe(false);
    expect(apiErrorSchema.safeParse({ ...minimalError, retryAfter: 1.5 }).success).toBe(false);
  });

  it('rejects an unknown reason', () => {
    expect(apiErrorSchema.safeParse({ ...minimalError, reason: 'provider_down' }).success).toBe(
      false,
    );
  });

  it('drops fields that are not in the contract, such as a stack trace', () => {
    const parsed = apiErrorSchema.parse({ ...minimalError, stack: 'Error: at line 1' });

    expect(parsed).not.toHaveProperty('stack');
  });
});

describe('errorResponseSchema', () => {
  it('wraps the error object in an "error" field', () => {
    const result = errorResponseSchema.safeParse({
      error: { type: 'rate_limited', message: 'Too many requests.', retryable: true },
    });

    expect(result.success).toBe(true);
  });

  it('rejects a bare error object without the wrapper', () => {
    const result = errorResponseSchema.safeParse({
      type: 'rate_limited',
      message: 'Too many requests.',
      retryable: true,
    });

    expect(result.success).toBe(false);
  });
});
