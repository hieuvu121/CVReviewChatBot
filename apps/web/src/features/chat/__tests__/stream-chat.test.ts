import type { ChatRequest } from '@cv-review/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NETWORK_ERROR, UNEXPECTED_ERROR } from '../../../api/api-error';
import { SAMPLE_REVIEW } from '../../../test/sample-review';
import { INTERRUPTED_ERROR, streamChat } from '../stream-chat';

const fetchMock = vi.fn<typeof fetch>();

const REQUEST: ChatRequest = {
  cvText: 'Alex Example CV',
  review: SAMPLE_REVIEW.review,
  history: [],
  question: 'How can I improve my summary?',
};

const DONE = { provider: 'gemini', model: 'm', usage: null, rateLimit: null };

/** A streamed response whose body arrives in exactly these byte chunks. */
function streamed(chunks: (string | Uint8Array)[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) =>
        controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk),
      );
      controller.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

const token = (text: string) => `event: token\ndata: ${JSON.stringify({ text })}\n\n`;
const done = `event: done\ndata: ${JSON.stringify(DONE)}\n\n`;

async function run(signal = new AbortController().signal) {
  const tokens: string[] = [];
  const end = await streamChat(REQUEST, { signal, onToken: (text) => tokens.push(text) });
  return { tokens, end };
}

describe('streamChat', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the request and passes each token on, then ends with done', async () => {
    fetchMock.mockResolvedValue(streamed([token('Add '), token('a summary.'), done]));

    const { tokens, end } = await run();

    expect(tokens).toEqual(['Add ', 'a summary.']);
    expect(end).toEqual({ type: 'done', done: DONE });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/chat');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify(REQUEST));
  });

  it('keeps a character split between two chunks whole', async () => {
    const bytes = new TextEncoder().encode(token('Café ✓'));
    const middleOfCheckMark = bytes.length - 6;
    fetchMock.mockResolvedValue(
      streamed([bytes.slice(0, middleOfCheckMark), bytes.slice(middleOfCheckMark), done]),
    );

    expect((await run()).tokens).toEqual(['Café ✓']);
  });

  it('ends with the error event the server sent', async () => {
    const error = { type: 'ai_unavailable', message: 'Busy.', retryable: true };
    fetchMock.mockResolvedValue(
      streamed([token('Partial'), `event: error\ndata: ${JSON.stringify(error)}\n\n`]),
    );

    expect(await run()).toEqual({ tokens: ['Partial'], end: { type: 'error', error } });
  });

  it('reads a JSON error sent before the stream started', async () => {
    const error = { type: 'ai_unavailable', message: 'Busy.', retryable: true, retryAfter: 60 };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error }), { status: 503 }));

    expect((await run()).end).toEqual({ type: 'error', error });
  });

  it('reports a lost connection when the body ends without done or error', async () => {
    fetchMock.mockResolvedValue(streamed([token('Half an ans')]));

    expect(await run()).toEqual({
      tokens: ['Half an ans'],
      end: { type: 'error', error: INTERRUPTED_ERROR },
    });
  });

  it('stops at an event that does not match the contract', async () => {
    fetchMock.mockResolvedValue(streamed(['event: token\ndata: {"txt":1}\n\n', done]));

    expect((await run()).end).toEqual({ type: 'error', error: UNEXPECTED_ERROR });
  });

  it('reports a network failure before any response', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    expect((await run()).end).toEqual({ type: 'error', error: NETWORK_ERROR });
  });

  it('rejects when the user stops the reply', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(() => {
      controller.abort();
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    });

    await expect(run(controller.signal)).rejects.toThrow('Aborted');
  });
});
