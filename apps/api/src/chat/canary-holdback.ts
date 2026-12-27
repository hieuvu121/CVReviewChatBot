import { containsCanary } from '../prompt/canary.js';

export interface HoldbackStep {
  /** Text that is safe to send to the client now (may be empty). */
  text: string;
  /** The canary appeared: send nothing more. */
  leaked: boolean;
}

/**
 * Checks a streamed reply for the canary (F3-chat.md → 3). The canary can arrive split over
 * several tokens, so the last `canary.length - 1` characters are held back until the next
 * token shows they do not start it. Text that was sent never contains the canary.
 */
export class CanaryHoldback {
  private held = '';
  private readonly keep: number;

  constructor(private readonly canary: string) {
    this.keep = canary.length - 1;
  }

  push(token: string): HoldbackStep {
    this.held += token;
    if (containsCanary(this.held, this.canary)) return { text: '', leaked: true };
    const safeLength = Math.max(0, this.held.length - this.keep);
    const text = this.held.slice(0, safeLength);
    this.held = this.held.slice(safeLength);
    return { text, leaked: false };
  }

  /** The end of the reply: everything held back can go, after a last check. */
  flush(): HoldbackStep {
    const text = this.held;
    this.held = '';
    if (containsCanary(text, this.canary)) return { text: '', leaked: true };
    return { text, leaked: false };
  }
}
