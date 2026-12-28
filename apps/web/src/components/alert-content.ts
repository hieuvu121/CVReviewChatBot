import type { ApiError, ErrorType } from '@cv-review/shared';

import { NETWORK_ERROR } from '../api/api-error';
import { retryHint } from '../api/retry-hint';

/** docs/design/features/F7-ui-redesign.md → 4. */
export type AlertKind = 'error' | 'offline' | 'wait' | 'daily-limit' | 'temporary';

/** Where the alert is shown: the hint says what is kept there. */
export type AlertContext = 'upload' | 'review' | 'chat';

export interface AlertContent {
  kind: AlertKind;
  /** The smaller second line, when there is something useful to add. */
  hint?: string;
  /** Wait: seconds before Try again turns on. */
  countdownSeconds?: number;
  /** Whether a Try again button is shown (it may start disabled, see countdownSeconds). */
  canRetry: boolean;
}

/** A wait this short is counted down on the button; a longer one is a daily limit. */
export const COUNTDOWN_MAX_SECONDS = 120;

/** What the user can do about a final error, beyond the server's message. */
const HINTS_BY_TYPE: Partial<Record<ErrorType, string>> = {
  cv_unsafe: 'Press Start over to upload a new PDF.',
  not_a_cv: 'Press Start over to upload your CV.',
  pdf_no_text: 'In Word or Google Docs, use File → Download → PDF, then upload that file.',
};

const HINTS_BY_CONTEXT: Record<AlertContext, Partial<Record<AlertKind, string>>> = {
  upload: {},
  review: {
    offline: 'Your CV is kept.',
    wait: 'Your CV is kept.',
    temporary: 'Your CV is kept. Try again in a moment.',
  },
  chat: {
    offline: 'Your question is kept.',
    wait: 'Your question and this chat are kept.',
    temporary: 'Try again asks the same question again.',
  },
};

/** The network error survives a page reload as a copy, so it is matched by its words. */
function isNetworkError(error: ApiError): boolean {
  return error.type === NETWORK_ERROR.type && error.message === NETWORK_ERROR.message;
}

function kindOf(error: ApiError): AlertKind {
  if (!error.retryable) return 'error';
  if (isNetworkError(error)) return 'offline';
  const wait = error.retryAfter;
  if (wait !== undefined && wait > COUNTDOWN_MAX_SECONDS) return 'daily-limit';
  if (error.type === 'rate_limited') return 'wait';
  return 'temporary';
}

/** How an API error is shown: its kind, the hint under the message, and the retry rule. */
export function alertContent(error: ApiError, context: AlertContext): AlertContent {
  const kind = kindOf(error);
  const hint =
    kind === 'daily-limit'
      ? retryHint(error)
      : (HINTS_BY_TYPE[error.type] ?? HINTS_BY_CONTEXT[context][kind]);
  return {
    kind,
    hint,
    canRetry: kind === 'offline' || kind === 'wait' || kind === 'temporary',
    // A 429 without retryAfter (from the platform) waits the one minute the message asks for.
    countdownSeconds: kind === 'wait' ? (error.retryAfter ?? 60) : undefined,
  };
}
