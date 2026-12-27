import { describe, expect, it } from 'vitest';

import { apiErrorFromResponse } from '../api-error';

describe('apiErrorFromResponse', () => {
  it('returns the error the API sent', () => {
    const body = JSON.stringify({
      error: { type: 'pdf_no_text', message: 'No text.', retryable: false },
    });

    expect(apiErrorFromResponse(422, body)).toEqual({
      type: 'pdf_no_text',
      message: 'No text.',
      retryable: false,
    });
  });

  it('maps a platform error page by status', () => {
    expect(apiErrorFromResponse(413, '<html>Request Entity Too Large</html>').type).toBe(
      'file_too_large',
    );
    expect(apiErrorFromResponse(429, '').type).toBe('rate_limited');
  });

  it('falls back to a retryable internal error', () => {
    expect(apiErrorFromResponse(502, '{"unexpected":true}')).toMatchObject({
      type: 'internal',
      retryable: true,
    });
  });
});
