import { type ApiError, errorResponseSchema } from '@cv-review/shared';

/** A failed API call, carrying the shared error object the UI shows. */
export class ApiRequestError extends Error {
  constructor(readonly apiError: ApiError) {
    super(apiError.message);
    this.name = 'ApiRequestError';
  }
}

/** No response at all: the connection, not our server (shown as "offline", F7 4). */
export const NETWORK_ERROR: ApiError = {
  type: 'internal',
  message: 'You seem to be offline. Check your connection and try again.',
  retryable: true,
};

/** Also used when an OK response does not match its schema. */
export const UNEXPECTED_ERROR: ApiError = {
  type: 'internal',
  message: 'Something went wrong on our side. Please try again.',
  retryable: true,
};

/** Errors that come from the hosting platform, not from our API, so they have no JSON body. */
const BY_STATUS: Record<number, ApiError> = {
  413: {
    type: 'file_too_large',
    message: 'This file is larger than 4 MB. Please upload a smaller PDF.',
    retryable: false,
  },
  429: {
    type: 'rate_limited',
    message: 'Too many requests. Please wait a moment and try again.',
    retryable: true,
  },
};

/** The error the API sent, or a fitting one when the body is not our error format. */
export function apiErrorFromResponse(status: number, body: string): ApiError {
  try {
    const parsed = errorResponseSchema.safeParse(JSON.parse(body));
    if (parsed.success) return parsed.data.error;
  } catch {
    // Not JSON: an HTML error page from the platform, handled by status below.
  }
  return BY_STATUS[status] ?? UNEXPECTED_ERROR;
}
