import type { ApiError } from '@cv-review/shared';

import { retryHint } from '../api/retry-hint';

interface ErrorAlertProps {
  error: ApiError;
  /** Shown as "Try again" only when the error is retryable. */
  onRetry?: () => void;
}

/** The one error component (API.md → Error format): `retryable` decides the Retry action. */
export function ErrorAlert({ error, onRetry }: ErrorAlertProps) {
  const hint = retryHint(error);
  return (
    <div role="alert" className="alert">
      <p>{error.message}</p>
      {hint && <p>{hint}</p>}
      {error.retryable && onRetry && (
        <button type="button" className="button button--secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
