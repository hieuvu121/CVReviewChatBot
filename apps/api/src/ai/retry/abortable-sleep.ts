import { AbortedError } from '../ai-errors.js';

/** Waits `ms`, or stops at once with AbortedError when `signal` aborts. Leaves no timer behind.
waiting timer for 2 retrying different-> normal count of js can't cancelled, user can click stop during the time
*/
export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new AbortedError('cancelled before waiting to retry'));
      return;
    }
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new AbortedError('cancelled while waiting to retry'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
