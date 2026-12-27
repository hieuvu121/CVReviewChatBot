import { LIMITS } from '@cv-review/shared';
import { describe, expect, it } from 'vitest';

import { type ChatEntry, addUsage, historyFor, restoreEntries } from '../chat-entries';

const user = (content: string): ChatEntry => ({ id: content, role: 'user', content });
const reply = (content: string, status: Extract<ChatEntry, { role: 'assistant' }>['status']) =>
  ({ id: `${content}-${status}`, role: 'assistant', content, status }) as ChatEntry;

describe('historyFor', () => {
  it('sends questions and complete, truncated and stopped replies', () => {
    const history = historyFor([
      user('q1'),
      reply('a1', 'complete'),
      user('q2'),
      reply('a2', 'truncated'),
      user('q3'),
      reply('a3', 'stopped'),
    ]);

    expect(history.map((message) => message.content)).toEqual(['q1', 'a1', 'q2', 'a2', 'q3', 'a3']);
  });

  it('never sends failed or interrupted replies, but keeps their questions', () => {
    const history = historyFor([
      user('q1'),
      reply('', 'failed'),
      user('q2'),
      reply('half an ans', 'interrupted'),
    ]);

    expect(history).toEqual([
      { role: 'user', content: 'q1' },
      { role: 'user', content: 'q2' },
    ]);
  });

  it('skips a reply stopped before any text', () => {
    expect(historyFor([user('q1'), reply('', 'stopped')])).toEqual([
      { role: 'user', content: 'q1' },
    ]);
  });

  it('sends only the last 10 messages, each cut to the length limit', () => {
    const entries = Array.from({ length: 12 }, (_, index) =>
      index % 2 === 0 ? user(`q${index}`) : reply('x'.repeat(5_000), 'complete'),
    );

    const history = historyFor(entries);

    expect(history).toHaveLength(LIMITS.historyMaxMessages);
    expect(history[0]!.content).toBe('q2');
    expect(history[1]!.content).toHaveLength(LIMITS.historyMessageMaxChars);
  });
});

describe('restoreEntries', () => {
  it('marks a reply that was streaming during a refresh as interrupted', () => {
    expect(
      restoreEntries([user('q'), reply('Part', 'streaming'), reply('Done', 'complete')]),
    ).toEqual([
      user('q'),
      { ...reply('Part', 'streaming'), status: 'interrupted' },
      reply('Done', 'complete'),
    ]);
  });
});

describe('addUsage', () => {
  it('adds a call to the session total, and ignores a missing one', () => {
    const total = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };

    expect(addUsage(total, { inputTokens: 1, outputTokens: 2, totalTokens: 3 })).toEqual({
      inputTokens: 11,
      outputTokens: 7,
      totalTokens: 18,
    });
    expect(addUsage(total, null)).toBe(total);
  });
});
