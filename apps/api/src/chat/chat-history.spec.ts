import type { ChatMessage } from '@cv-review/shared';
import { describe, expect, it } from 'vitest';

import { trimHistory } from './chat-history.js';

/** 400 characters ≈ 110 estimated tokens each. */
const message = (role: ChatMessage['role'], label: string): ChatMessage => ({
  role,
  content: label.padEnd(400, '.'),
});

const history = [
  message('user', 'q1'),
  message('assistant', 'a1'),
  message('user', 'q2'),
  message('assistant', 'a2'),
];

describe('trimHistory', () => {
  it('keeps everything when it fits', () => {
    expect(trimHistory(history, 10_000)).toEqual(history);
  });

  it('keeps the newest messages first and drops the oldest', () => {
    expect(trimHistory(history, 220)).toEqual([history[2], history[3]]);
  });

  it('never starts with an assistant message', () => {
    // 3 messages fit (a1, q2, a2): the leading a1 is dropped.
    expect(trimHistory(history, 330)).toEqual([history[2], history[3]]);
  });

  it('stops at the first message that does not fit, even if an older one is smaller', () => {
    const mixed = [{ role: 'user' as const, content: 'short' }, message('assistant', 'long')];

    expect(trimHistory(mixed, 50)).toEqual([]);
  });

  it('returns nothing for an empty history or no budget', () => {
    expect(trimHistory([], 1_000)).toEqual([]);
    expect(trimHistory(history, 0)).toEqual([]);
  });
});
