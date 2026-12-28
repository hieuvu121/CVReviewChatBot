/** One limit: at most `limit` requests per `ms`, counted in fixed windows (F6 design → 1). */
export interface WindowRule {
  ms: number;
  limit: number;
  /** Shown to the user when this limit is reached. */
  message: string;
}

export type LimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number; message: string };

interface Count {
  windowStart: number;
  count: number;
}

/**
 * Counts requests per key (an IP) in fixed windows, e.g. this minute and this UTC day: a
 * window starts at a multiple of its length since the epoch. In memory, per instance.
 * A rejected request is not counted. At most `maxKeys` keys are kept; the least recently
 * seen is dropped first, so memory stays bounded.
 */
export class FixedWindowLimiter {
  private readonly counts = new Map<string, Count[]>();

  constructor(
    private readonly rules: readonly WindowRule[],
    private readonly maxKeys = 10_000,
  ) {}

  hit(key: string, now: number): LimitResult {
    const counts = this.current(key, now);
    for (const [index, rule] of this.rules.entries()) {
      const { windowStart, count } = counts[index]!;
      if (count >= rule.limit) {
        const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + rule.ms - now) / 1000));
        return { allowed: false, retryAfterSeconds, message: rule.message };
      }
    }
    counts.forEach((entry) => (entry.count += 1));
    return { allowed: true };
  }

  /** This key's counts for the current windows; moved to the end as the most recently seen. */
  private current(key: string, now: number): Count[] {
    const stored = this.counts.get(key);
    this.counts.delete(key);
    const counts = this.rules.map((rule, index) => {
      const windowStart = Math.floor(now / rule.ms) * rule.ms;
      const previous = stored?.[index];
      // An older window has expired: it starts again from zero.
      return previous?.windowStart === windowStart ? previous : { windowStart, count: 0 };
    });
    this.counts.set(key, counts);
    if (this.counts.size > this.maxKeys) {
      const oldest = this.counts.keys().next().value;
      if (oldest !== undefined) this.counts.delete(oldest);
    }
    return counts;
  }
}
