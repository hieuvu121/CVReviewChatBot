import { type ReviewResponse, reviewResponseSchema } from '@cv-review/shared';

import {
  ApiRequestError,
  NETWORK_ERROR,
  UNEXPECTED_ERROR,
  apiErrorFromResponse,
} from '../../api/api-error';

/** `POST /api/review`. Rejects with ApiRequestError, or an AbortError when `signal` aborts. */
export async function fetchReview(cvText: string, signal: AbortSignal): Promise<ReviewResponse> {
  let response: Response;
  try {
    response = await fetch('/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cvText }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiRequestError(NETWORK_ERROR);
  }

  const body = await response.text();
  if (!response.ok) {
    throw new ApiRequestError(apiErrorFromResponse(response.status, body));
  }
  try {
    return reviewResponseSchema.parse(JSON.parse(body));
  } catch {
    throw new ApiRequestError(UNEXPECTED_ERROR);
  }
}
