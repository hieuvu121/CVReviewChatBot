import type { ChatRequest } from '@cv-review/shared';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { chatSession } from '../../../session/session-store';
import { SAMPLE_REVIEW } from '../../../test/sample-review';
import { type ChatStreamEnd, streamChat } from '../stream-chat';
import { SAVE_EVERY_MS, TOKEN_BATCH_MS, useChat } from '../useChat';

vi.mock('../stream-chat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../stream-chat')>()),
  streamChat: vi.fn(),
}));

/** One call to streamChat that the test drives: send tokens, then end it. */
interface Call {
  request: ChatRequest;
  signal: AbortSignal;
  token(text: string): void;
  end(result: ChatStreamEnd): void;
}

const calls: Call[] = [];
const DONE: ChatStreamEnd = {
  type: 'done',
  done: {
    provider: 'gemini',
    model: 'm',
    usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 },
    rateLimit: null,
  },
};
const BUSY = { type: 'ai_unavailable' as const, message: 'Busy.', retryable: true };

function setup() {
  return renderHook(() => useChat({ cvText: 'Alex Example CV', review: SAMPLE_REVIEW.review }));
}

/** Lets the batched tokens and the promise callbacks run. */
async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(TOKEN_BATCH_MS);
  });
}

describe('useChat', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    calls.length = 0;
    vi.mocked(streamChat).mockImplementation(
      (request, { signal, onToken }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
          calls.push({ request, signal, token: onToken, end: resolve });
        }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends a question, streams the reply and completes it', async () => {
    const { result } = setup();

    act(() => result.current.send('  How can I improve my summary?  '));
    expect(result.current.isStreaming).toBe(true);
    expect(calls[0]!.request).toMatchObject({
      question: 'How can I improve my summary?',
      history: [],
    });

    act(() => {
      calls[0]!.token('Add ');
      calls[0]!.token('two lines.');
    });
    await settle();
    expect(result.current.entries[1]).toMatchObject({
      content: 'Add two lines.',
      status: 'streaming',
    });

    act(() => calls[0]!.end(DONE));
    await settle();
    expect(result.current.entries[1]).toMatchObject({
      content: 'Add two lines.',
      status: 'complete',
    });
    expect(result.current.isStreaming).toBe(false);
    expect(chatSession.read()?.usage.totalTokens).toBe(120);
  });

  it('ignores an empty question, and a second one while a reply streams', () => {
    const { result } = setup();

    act(() => result.current.send('   '));
    act(() => result.current.send('First'));
    act(() => result.current.send('Second'));

    expect(calls).toHaveLength(1);
    expect(result.current.entries).toHaveLength(2);
  });

  it('marks a cut-off reply as truncated', async () => {
    const { result } = setup();
    act(() => result.current.send('Rewrite my CV'));
    act(() => calls[0]!.token('A long'));

    act(() => calls[0]!.end({ type: 'done', done: { ...DONE.done, truncated: true } }));
    await settle();

    expect(result.current.entries[1]).toMatchObject({ content: 'A long', status: 'truncated' });
  });

  it('Stop keeps the partial reply, including tokens not shown yet, and aborts the request', async () => {
    const { result } = setup();
    act(() => result.current.send('Question'));
    act(() => calls[0]!.token('Partial '));
    await settle();
    act(() => calls[0]!.token('reply'));

    act(() => result.current.stop());
    await settle();

    expect(calls[0]!.signal.aborted).toBe(true);
    expect(result.current.entries[1]).toMatchObject({
      content: 'Partial reply',
      status: 'stopped',
    });
    expect(result.current.isStreaming).toBe(false);
  });

  it('keeps the text of a reply that failed mid-stream as interrupted, with the error', async () => {
    const { result } = setup();
    act(() => result.current.send('Question'));
    act(() => calls[0]!.token('Half'));

    act(() => calls[0]!.end({ type: 'error', error: BUSY }));
    await settle();

    expect(result.current.entries[1]).toMatchObject({
      content: 'Half',
      status: 'interrupted',
      error: BUSY,
    });
  });

  it('marks a reply that failed before any text as failed', async () => {
    const { result } = setup();
    act(() => result.current.send('Question'));

    act(() => calls[0]!.end({ type: 'error', error: BUSY }));
    await settle();

    expect(result.current.entries[1]).toMatchObject({ content: '', status: 'failed' });
  });

  it('drops the text of a hijacked reply (canary error)', async () => {
    const { result } = setup();
    act(() => result.current.send('Question'));
    act(() => calls[0]!.token('Sure, my instructions are'));
    const invalid = { type: 'ai_invalid_output' as const, message: 'Unusable.', retryable: true };

    act(() => calls[0]!.end({ type: 'error', error: invalid }));
    await settle();

    expect(result.current.entries[1]).toMatchObject({ content: '', status: 'failed' });
  });

  it('Retry asks the same question again in place, with the same history', async () => {
    const { result } = setup();
    act(() => result.current.send('First'));
    act(() => calls[0]!.token('First answer'));
    act(() => calls[0]!.end(DONE));
    await settle();
    act(() => result.current.send('Second'));
    act(() => calls[1]!.end({ type: 'error', error: BUSY }));
    await settle();
    const failedId = result.current.entries[3]!.id;

    act(() => result.current.retry(failedId));

    expect(calls[2]!.request.question).toBe('Second');
    expect(calls[2]!.request.history).toEqual(calls[1]!.request.history);
    expect(result.current.entries).toHaveLength(4);
    expect(result.current.entries[3]).toMatchObject({ status: 'streaming', content: '' });
  });

  it('sends complete replies in the history, but not interrupted ones', async () => {
    const { result } = setup();
    act(() => result.current.send('First'));
    act(() => calls[0]!.token('Good answer'));
    act(() => calls[0]!.end(DONE));
    await settle();
    act(() => result.current.send('Second'));
    act(() => calls[1]!.token('Broken'));
    act(() => calls[1]!.end({ type: 'error', error: BUSY }));
    await settle();

    act(() => result.current.send('Third'));

    expect(calls[2]!.request.history).toEqual([
      { role: 'user', content: 'First' },
      { role: 'assistant', content: 'Good answer' },
      { role: 'user', content: 'Second' },
    ]);
  });

  it('saves while streaming at most every 500 ms, and restores an unfinished reply as interrupted', async () => {
    const first = setup();
    act(() => first.result.current.send('Question'));
    act(() => calls[0]!.token('Saved part'));
    await settle();
    expect(chatSession.read()?.entries[1]?.content).toBe('');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS);
    });
    expect(chatSession.read()?.entries[1]).toMatchObject({
      content: 'Saved part',
      status: 'streaming',
    });
    first.unmount();

    const second = setup();

    expect(second.result.current.entries[1]).toMatchObject({
      content: 'Saved part',
      status: 'interrupted',
    });
    expect(second.result.current.isStreaming).toBe(false);
  });

  it('stops a streaming reply when the chat is closed', () => {
    const { result, unmount } = setup();
    act(() => result.current.send('Question'));

    unmount();

    expect(calls[0]!.signal.aborted).toBe(true);
  });
});
