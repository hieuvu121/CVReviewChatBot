import { AbortedError } from '../ai-errors.js';

/** Time limits for one whole request: every retry and every chain entry (F4 4.1). */
export const REQUEST_DEADLINES = {
  /** Review: until the complete reply. */
  generateMs: 50_000,
  /** Chat: until the first token; after that each entry's own stream limits apply. */
  firstTokenMs: 25_000,
} as const;

/**
 * Aborts `signal` when the caller cancels or when `ms` pass, whichever comes first.
 * `expired` tells the two apart. Call `clear()` when the deadline no longer applies.
 */
export class RequestDeadline {
  readonly signal: AbortSignal;
  private readonly controller = new AbortController();
  private readonly timer: ReturnType<typeof setTimeout>;

  constructor(callerSignal: AbortSignal, ms: number) {
    this.timer = setTimeout(() => {
      this.controller.abort(new AbortedError('whole-request deadline passed'));
    }, ms);
    this.signal = AbortSignal.any([callerSignal, this.controller.signal]);
  }

  get expired(): boolean {
    return this.controller.signal.aborted;
  }

  clear(): void {
    clearTimeout(this.timer);
  }
}
