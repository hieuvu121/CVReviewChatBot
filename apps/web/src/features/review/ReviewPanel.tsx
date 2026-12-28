import type { ApiError, Review, ReviewResponse } from '@cv-review/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiRequestError, UNEXPECTED_ERROR } from '../../api/api-error';
import { ErrorAlert } from '../../components/ErrorAlert';
import { reviewSession } from '../../session/session-store';
import { fetchReview } from './fetch-review';
import { ReviewSkeleton } from './ReviewSkeleton';
import { ReviewView } from './ReviewView';

type ReviewState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; response: ReviewResponse };

/**
 * Generates the review once per CV and keeps it in the session, so a refresh never calls
 * the AI again (F4 1). Loading, error with Try again, and success states.
 */
export function ReviewPanel({
  cvText,
  onReady,
  onFinalError,
}: {
  cvText: string;
  /** Called with the review once it is shown, so the chat can use it. */
  onReady?: (review: Review) => void;
  /** Called when the review failed for good (no Try again), so the chat can say why it is closed. */
  onFinalError?: () => void;
}) {
  const [state, setState] = useState<ReviewState>(() => {
    const stored = reviewSession.read();
    return stored ? { status: 'ready', response: stored } : { status: 'loading' };
  });
  const controller = useRef<AbortController | null>(null);

  /** Sends the request; the caller has already shown the loading state. */
  const request = useCallback(() => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;

    fetchReview(cvText, current.signal)
      .then((response) => {
        reviewSession.write(response);
        setState({ status: 'ready', response });
      })
      .catch((error: unknown) => {
        if (current.signal.aborted) return;
        setState({
          status: 'error',
          error: error instanceof ApiRequestError ? error.apiError : UNEXPECTED_ERROR,
        });
      });
  }, [cvText]);

  // Only when the session has no review yet. Cleanup cancels a request still running.
  useEffect(() => {
    if (reviewSession.read() === undefined) request();
    return () => controller.current?.abort();
  }, [request]);

  useEffect(() => {
    if (state.status === 'ready') onReady?.(state.response.review);
    if (state.status === 'error' && !state.error.retryable) onFinalError?.();
  }, [state, onReady, onFinalError]);

  function retry() {
    setState({ status: 'loading' });
    request();
  }

  if (state.status === 'ready') return <ReviewView review={state.response.review} />;
  if (state.status === 'error')
    return <ErrorAlert error={state.error} context="review" onRetry={retry} />;
  return <ReviewSkeleton />;
}
