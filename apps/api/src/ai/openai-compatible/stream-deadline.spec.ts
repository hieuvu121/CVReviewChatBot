import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StreamDeadline } from './stream-deadline.js';

const timeouts = { firstChunkMs: 12_000, betweenChunksMs: 10_000, totalMs: 60_000 };

describe('StreamDeadline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fires when no first chunk arrives in time', () => {
    const deadline = new StreamDeadline(timeouts);

    vi.advanceTimersByTime(11_999);
    expect(deadline.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);

    expect(deadline.signal.aborted).toBe(true);
    expect(deadline.expired).toBe('no first chunk within 12000 ms');
  });

  it('restarts the silence limit on every chunk', () => {
    const deadline = new StreamDeadline(timeouts);

    vi.advanceTimersByTime(8_000);
    deadline.chunkReceived();
    vi.advanceTimersByTime(9_999);
    expect(deadline.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);

    expect(deadline.expired).toBe('no chunk for 10000 ms');
  });

  it('fires on the whole-reply limit even while chunks keep coming', () => {
    const deadline = new StreamDeadline(timeouts);

    for (let elapsed = 0; elapsed < 60_000; elapsed += 5_000) {
      vi.advanceTimersByTime(5_000);
      if (!deadline.signal.aborted) {
        deadline.chunkReceived();
      }
    }

    expect(deadline.expired).toBe('the whole reply took over 60000 ms');
  });

  it('leaves no timer behind after clear()', () => {
    const deadline = new StreamDeadline(timeouts);
    deadline.chunkReceived();

    deadline.clear();

    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(120_000);
    expect(deadline.signal.aborted).toBe(false);
  });
});
