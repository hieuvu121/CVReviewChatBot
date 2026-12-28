import { describe, expect, it } from 'vitest';

import { FixedWindowLimiter } from './fixed-window-limiter.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const rules = [
  { ms: MINUTE, limit: 2, message: 'minute' },
  { ms: DAY, limit: 3, message: 'day' },
];
/** A time at the start of a UTC day, so the minute and the day windows line up. */
const START = Date.UTC(2026, 11, 27);

describe('FixedWindowLimiter', () => {
  it('allows up to the limit, then says when to retry', () => {
    const limiter = new FixedWindowLimiter(rules);

    expect(limiter.hit('ip', START)).toEqual({ allowed: true });
    expect(limiter.hit('ip', START + 1_000)).toEqual({ allowed: true });
    expect(limiter.hit('ip', START + 20_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 40,
      message: 'minute',
    });
  });

  it('starts counting again in the next window', () => {
    const limiter = new FixedWindowLimiter(rules);
    limiter.hit('ip', START);
    limiter.hit('ip', START);

    expect(limiter.hit('ip', START + MINUTE).allowed).toBe(true);
  });

  it('applies the daily limit across minutes, until the next UTC day', () => {
    const limiter = new FixedWindowLimiter(rules);
    limiter.hit('ip', START);
    limiter.hit('ip', START + MINUTE);
    limiter.hit('ip', START + 2 * MINUTE);

    const blocked = limiter.hit('ip', START + 3 * MINUTE);
    expect(blocked).toMatchObject({ allowed: false, message: 'day' });
    expect(blocked.allowed === false && blocked.retryAfterSeconds).toBe((DAY - 3 * MINUTE) / 1000);
    expect(limiter.hit('ip', START + DAY).allowed).toBe(true);
  });

  it('does not count a rejected request', () => {
    const limiter = new FixedWindowLimiter([{ ms: MINUTE, limit: 1, message: 'minute' }]);
    limiter.hit('ip', START);
    limiter.hit('ip', START + 1);
    limiter.hit('ip', START + 2);

    expect(limiter.hit('ip', START + MINUTE).allowed).toBe(true);
  });

  it('counts each IP on its own', () => {
    const limiter = new FixedWindowLimiter([{ ms: MINUTE, limit: 1, message: 'minute' }]);
    limiter.hit('a', START);

    expect(limiter.hit('b', START).allowed).toBe(true);
    expect(limiter.hit('a', START).allowed).toBe(false);
  });

  it('keeps at most maxKeys IPs, dropping the least recently seen', () => {
    const limiter = new FixedWindowLimiter([{ ms: MINUTE, limit: 1, message: 'minute' }], 2);
    limiter.hit('a', START);
    limiter.hit('b', START);
    limiter.hit('a', START); // a is now the most recently seen
    limiter.hit('c', START); // drops b

    expect(limiter.hit('a', START).allowed).toBe(false); // a was kept
    expect(limiter.hit('b', START).allowed).toBe(true); // b was forgotten
  });

  it('never asks to wait less than a second', () => {
    const limiter = new FixedWindowLimiter([{ ms: MINUTE, limit: 1, message: 'minute' }]);
    limiter.hit('ip', START + MINUTE - 10);

    expect(limiter.hit('ip', START + MINUTE - 5)).toMatchObject({ retryAfterSeconds: 1 });
  });
});
