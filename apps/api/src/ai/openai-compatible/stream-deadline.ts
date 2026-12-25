/** Time limits for a streamed reply (chat), F4 4.1. */
export interface StreamTimeouts {
  /** From sending the request to the first valid chunk. */
  firstChunkMs: number;
  /** Longest silence between two valid chunks. */
  betweenChunksMs: number;
  /** The whole reply; never extended. */
  totalMs: number;
}

export const STREAM_TIMEOUTS: StreamTimeouts = {
  firstChunkMs: 12_000,
  betweenChunksMs: 10_000,
  totalMs: 60_000,
};

/**
 * Aborts `signal` when a stream goes quiet for too long or runs too long. Any valid chunk
 * counts as progress, including reasoning-only chunks, so a model that is thinking is not
 * timed out. Call `clear()` when the stream ends, however it ends.
 */
export class StreamDeadline {
  /** Which limit fired, for the TimeoutError message; undefined while none has. */
  expired?: string;
  private readonly controller = new AbortController();
  private readonly totalTimer: ReturnType<typeof setTimeout>;
  private silenceTimer: ReturnType<typeof setTimeout>;

  constructor(private readonly timeouts: StreamTimeouts) {
    this.totalTimer = setTimeout(
      () => this.expire(`the whole reply took over ${timeouts.totalMs} ms`),
      timeouts.totalMs,
    );
    this.silenceTimer = setTimeout(
      () => this.expire(`no first chunk within ${timeouts.firstChunkMs} ms`),
      timeouts.firstChunkMs,
    );
  }

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  chunkReceived(): void {
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(
      () => this.expire(`no chunk for ${this.timeouts.betweenChunksMs} ms`),
      this.timeouts.betweenChunksMs,
    );
  }

  clear(): void {
    clearTimeout(this.totalTimer);
    clearTimeout(this.silenceTimer);
  }

  private expire(reason: string): void {
    this.expired = reason;
    this.clear();
    this.controller.abort(new Error(reason));
  }
}
