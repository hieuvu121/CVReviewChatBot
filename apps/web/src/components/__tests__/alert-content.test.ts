import type { ApiError } from '@cv-review/shared';

import { NETWORK_ERROR } from '../../api/api-error';
import { alertContent } from '../alert-content';

const BUSY: ApiError = { type: 'ai_unavailable', message: 'The AI is busy.', retryable: true };

describe('alertContent', () => {
  it('shows a final error without Try again', () => {
    const error: ApiError = { type: 'file_too_large', message: 'Too big.', retryable: false };

    expect(alertContent(error, 'upload')).toEqual({
      kind: 'error',
      hint: undefined,
      canRetry: false,
      countdownSeconds: undefined,
    });
  });

  it('adds what the user can do for cv_unsafe and pdf_no_text', () => {
    const unsafe: ApiError = { type: 'cv_unsafe', message: 'Unsafe.', retryable: false };
    const scanned: ApiError = { type: 'pdf_no_text', message: 'No text.', retryable: false };

    expect(alertContent(unsafe, 'review').hint).toBe('Press Start over to upload a new PDF.');
    expect(alertContent(scanned, 'upload').hint).toMatch(/File → Download → PDF/);
  });

  it('tells the user to upload their CV when the document is not a CV', () => {
    const notCv: ApiError = { type: 'not_a_cv', message: 'Not a CV.', retryable: false };

    expect(alertContent(notCv, 'review')).toMatchObject({
      kind: 'error',
      hint: 'Press Start over to upload your CV.',
      canRetry: false,
    });
  });

  it('calls the network error offline, also after a reload copied it', () => {
    expect(alertContent({ ...NETWORK_ERROR }, 'chat')).toMatchObject({
      kind: 'offline',
      hint: 'Your question is kept.',
      canRetry: true,
    });
  });

  it('counts down a rate limit, from retryAfter or one minute', () => {
    const limited: ApiError = { type: 'rate_limited', message: 'Wait.', retryable: true };

    expect(alertContent({ ...limited, retryAfter: 42 }, 'chat')).toMatchObject({
      kind: 'wait',
      countdownSeconds: 42,
      canRetry: true,
      hint: 'Your question and this chat are kept.',
    });
    expect(alertContent(limited, 'review').countdownSeconds).toBe(60);
  });

  it('treats a wait of hours as a daily limit with no Try again', () => {
    const daily: ApiError = {
      type: 'rate_limited',
      message: 'Come back tomorrow.',
      retryable: true,
      retryAfter: 9 * 3_600,
    };

    expect(alertContent(daily, 'chat')).toMatchObject({
      kind: 'daily-limit',
      canRetry: false,
      hint: 'You can try again in about 9 hours.',
    });
  });

  it('offers Try again for any other retryable error, with a hint for where it is', () => {
    expect(alertContent(BUSY, 'review')).toMatchObject({
      kind: 'temporary',
      canRetry: true,
      hint: 'Your CV is kept. Try again in a moment.',
    });
    expect(alertContent(BUSY, 'upload').hint).toBeUndefined();
  });
});
