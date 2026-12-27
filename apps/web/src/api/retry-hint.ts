import type { ApiError } from '@cv-review/shared';

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** "You can try again in about 3 hours." from `retryAfter`, when it is worth saying. */
export function retryHint(error: ApiError): string | undefined {
  const seconds = error.retryAfter;
  if (seconds === undefined || seconds < MINUTE) return undefined;
  if (seconds < HOUR) {
    const minutes = Math.ceil(seconds / MINUTE);
    return `You can try again in about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  }
  const hours = Math.ceil(seconds / HOUR);
  return `You can try again in about ${hours} ${hours === 1 ? 'hour' : 'hours'}.`;
}
