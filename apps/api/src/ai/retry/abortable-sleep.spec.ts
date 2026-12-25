import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbortedError } from '../ai-errors.js';
import { sleep } from './abortable-sleep.js';

describe('sleep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves after the wait', async () => {
    let done = false;
    const waiting = sleep(1_000, new AbortController().signal).then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await waiting;

    expect(done).toBe(true);
  });

  it('stops at once with AbortedError and clears its timer', async () => {
    const controller = new AbortController();
    const waiting = sleep(5_000, controller.signal);

    controller.abort();

    await expect(waiting).rejects.toBeInstanceOf(AbortedError);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not wait at all when already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(sleep(5_000, controller.signal)).rejects.toBeInstanceOf(AbortedError);
    expect(vi.getTimerCount()).toBe(0);
  });
});
