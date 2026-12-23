import {
  BadRequestException,
  HttpException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { AppError } from './app-error.js';
import { toErrorResponse } from './to-error-response.js';

describe('toErrorResponse', () => {
  it('uses the status, message and retryable flag of an AppError type', () => {
    const response = toErrorResponse(new AppError('pdf_no_text', 'This PDF has no text.'));

    expect(response).toEqual({
      status: 422,
      body: { error: { type: 'pdf_no_text', message: 'This PDF has no text.', retryable: false } },
    });
  });

  it('passes retryAfter and reason through when set', () => {
    const error = new AppError('ai_unavailable', 'The free AI quota is used up.', {
      retryAfter: 3600,
      reason: 'quota_exhausted',
    });

    expect(toErrorResponse(error)).toEqual({
      status: 503,
      body: {
        error: {
          type: 'ai_unavailable',
          message: 'The free AI quota is used up.',
          retryable: true,
          retryAfter: 3600,
          reason: 'quota_exhausted',
        },
      },
    });
  });

  it('keeps 404 for unknown routes and reports it as invalid input', () => {
    const response = toErrorResponse(new NotFoundException());

    expect(response.status).toBe(404);
    expect(response.body.error.type).toBe('invalid_input');
  });

  it('maps malformed JSON and oversized bodies to invalid input', () => {
    expect(toErrorResponse(new BadRequestException()).body.error.type).toBe('invalid_input');
    expect(toErrorResponse(new PayloadTooLargeException()).status).toBe(400);
  });

  it('maps a 429 from the framework to rate_limited', () => {
    const response = toErrorResponse(new HttpException('Too Many Requests', 429));

    expect(response.status).toBe(429);
    expect(response.body.error).toMatchObject({ type: 'rate_limited', retryable: true });
  });

  it('hides the message of any unexpected error', () => {
    const response = toErrorResponse(new Error('connect failed: password=hunter2'));

    expect(response.status).toBe(500);
    expect(response.body.error.type).toBe('internal');
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
  });

  it('treats a thrown non-error value as internal', () => {
    expect(toErrorResponse('boom').status).toBe(500);
  });
});
