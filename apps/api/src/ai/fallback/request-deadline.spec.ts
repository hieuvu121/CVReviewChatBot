import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestDeadline } from './request-deadline.js';

describe('RequestDeadline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('aborts and is expired once the time passes', () => {
    const deadline = new RequestDeadline(new AbortController().signal, 1_000);

    vi.advanceTimersByTime(999);
    expect(deadline.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);

    expect(deadline.signal.aborted).toBe(true);
    expect(deadline.expired).toBe(true);
  });

  it('aborts without being expired when the caller cancels', () => {
    const caller = new AbortController();
    const deadline = new RequestDeadline(caller.signal, 1_000);

    caller.abort();

    expect(deadline.signal.aborted).toBe(true);
    expect(deadline.expired).toBe(false);
    deadline.clear();
  });

  it('never aborts after clear() and leaves no timer', () => {
    const deadline = new RequestDeadline(new AbortController().signal, 1_000);

    deadline.clear();
    vi.advanceTimersByTime(5_000);

    expect(deadline.signal.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
