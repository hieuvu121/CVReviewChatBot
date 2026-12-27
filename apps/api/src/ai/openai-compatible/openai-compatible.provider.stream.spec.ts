import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AIRequest, AIStreamChunk } from '../ai-provider.js';
import { AbortedError, ProviderError, RateLimitError, TimeoutError } from '../ai-errors.js';
import {
  OpenAICompatibleProvider,
  type OpenAICompatibleConfig,
} from './openai-compatible.provider.js';

const encoder = new TextEncoder();

function buildRequest(overrides: Partial<AIRequest> = {}): AIRequest {
  return {
    messages: [{ role: 'user', content: 'How can I improve my summary?' }],
    maxTokens: 1000,
    temperature: 0.5,
    signal: new AbortController().signal,
    ...overrides,
  };
}

function buildProvider(fetchFake: typeof fetch, config: Partial<OpenAICompatibleConfig> = {}) {
  return new OpenAICompatibleProvider({
    provider: 'groq',
    model: 'openai/gpt-oss-20b',
    baseUrl: 'https://api.example.test/v1',
    apiKey: 'test-key',
    fetch: fetchFake,
    now: () => new Date('2026-12-25T10:00:00.000Z'),
    ...config,
  });
}

/**
 * A fetch whose body the test feeds piece by piece (`initialText` is there from the start). Like the real fetch, the body fails
 * once the request's signal aborts.
 */
function controllableFetch(initialText = '') {
  let push: (text: string) => void = () => undefined;
  let end: () => void = () => undefined;
  let cancelled = false;
  const fetchFake = vi.fn<typeof fetch>((_url, requestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        push = (text) => controller.enqueue(encoder.encode(text));
        if (initialText !== '') {
          push(initialText);
        }
        end = () => controller.close();
        requestInit?.signal?.addEventListener('abort', () =>
          controller.error(new Error('aborted')),
        );
      },
      cancel() {
        cancelled = true;
      },
    });
    return Promise.resolve(new Response(body));
  });
  return {
    fetchFake,
    push: (text: string) => push(text),
    end: () => end(),
    wasCancelled: () => cancelled,
  };
}

function respondWithText(text: string, init: ResponseInit = {}) {
  return vi.fn<typeof fetch>(() => Promise.resolve(new Response(text, init)));
}

function sse(...chunks: object[]): string {
  return chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + 'data: [DONE]\n\n';
}

function contentChunk(content: string, finishReason: string | null = null): object {
  return { choices: [{ delta: { content }, finish_reason: finishReason }] };
}

const reasoningChunk = { choices: [{ delta: { reasoning: 'thinking' }, finish_reason: null }] };

async function collect(stream: AsyncIterable<AIStreamChunk>): Promise<AIStreamChunk[]> {
  const chunks: AIStreamChunk[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return chunks;
}

/** Reads a stream into `received` and returns the error it ended with, if any. */
async function readUntilError(
  stream: AsyncIterable<AIStreamChunk>,
  received: AIStreamChunk[] = [],
): Promise<unknown> {
  try {
    for await (const chunk of stream) {
      received.push(chunk);
    }
  } catch (error) {
    return error;
  }
  return undefined;
}

function tokensOf(chunks: AIStreamChunk[]): string {
  return chunks.map((chunk) => (chunk.type === 'token' ? chunk.text : '')).join('');
}

describe('OpenAICompatibleProvider.stream', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks for a stream with usage, keeping extraParams', async () => {
    const fetchFake = respondWithText(sse(contentChunk('Hi', 'stop')));

    await collect(
      buildProvider(fetchFake, { extraParams: { reasoning_effort: 'low' } }).stream(buildRequest()),
    );

    const init = fetchFake.mock.calls[0]?.[1];
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '') as object;
    expect(body).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
      reasoning_effort: 'low',
      max_tokens: 1000,
    });
  });

  it('streams a real Gemini reply: tokens, then one done with usage', async () => {
    const fixture = readFileSync(new URL('./fixtures/gemini-stream.sse.txt', import.meta.url));
    const fetchFake = respondWithText(fixture.toString('utf8'));

    const chunks = await collect(buildProvider(fetchFake).stream(buildRequest()));

    expect(tokensOf(chunks)).toBe('Hello, friend! Hi.');
    expect(chunks.at(-1)).toEqual({
      type: 'done',
      meta: {
        provider: 'groq',
        model: 'openai/gpt-oss-20b',
        usage: { inputTokens: 7, outputTokens: 6, totalTokens: 13 },
        rateLimit: null,
      },
    });
    expect(chunks.filter((chunk) => chunk.type === 'done')).toHaveLength(1);
  });

  it('streams a real Groq reply without reasoning, with rate-limit headers', async () => {
    const fixture = readFileSync(
      new URL('./fixtures/groq-stream-reasoning.sse.txt', import.meta.url),
    );
    const fetchFake = respondWithText(fixture.toString('utf8'), {
      headers: { 'x-ratelimit-remaining-requests': '97' },
    });

    const chunks = await collect(buildProvider(fetchFake).stream(buildRequest()));
    const done = chunks.at(-1);

    expect(tokensOf(chunks)).not.toMatch(/Need to/);
    expect(done).toMatchObject({
      type: 'done',
      meta: {
        usage: { inputTokens: 77, outputTokens: 54, totalTokens: 131 },
        rateLimit: { remainingRequests: 97 },
      },
    });
  });

  it.each(['length', 'content_filter'])(
    'keeps the tokens and marks done as truncated on %s',
    async (finishReason) => {
      const fetchFake = respondWithText(
        sse(contentChunk('Add '), contentChunk('numb', finishReason)),
      );

      const chunks = await collect(buildProvider(fetchFake).stream(buildRequest()));

      expect(tokensOf(chunks)).toBe('Add numb');
      expect(chunks.at(-1)).toMatchObject({ type: 'done', truncated: true });
    },
  );

  it('leaves truncated out of a complete reply', async () => {
    const chunks = await collect(
      buildProvider(respondWithText(sse(contentChunk('Done.', 'stop')))).stream(buildRequest()),
    );

    expect(chunks.at(-1)).not.toHaveProperty('truncated');
  });

  it.each([
    ['an empty reply', sse(contentChunk('', 'stop'))],
    [
      'a cut-off reply with no text (reasoning used every token)',
      sse(reasoningChunk, contentChunk('', 'length')),
    ],
  ])('rejects %s as non-retryable', async (_name, text) => {
    const error = await readUntilError(buildProvider(respondWithText(text)).stream(buildRequest()));

    expect(error).toMatchObject({ name: 'ProviderError', retryable: false });
    expect((error as Error).message).toContain('empty reply');
  });

  it('treats a stream that ends without a finish reason as a retryable cut connection', async () => {
    const text = `data: ${JSON.stringify(contentChunk('Half'))}\n\n`;
    const received: AIStreamChunk[] = [];

    const error = await readUntilError(
      buildProvider(respondWithText(text)).stream(buildRequest()),
      received,
    );

    expect(tokensOf(received)).toBe('Half');
    expect(error).toMatchObject({ name: 'ProviderError', retryable: true });
  });

  it('passes on an error reported inside the stream', async () => {
    const text = sse(contentChunk('A'), { error: { message: 'upstream failed' } });

    const error = await readUntilError(buildProvider(respondWithText(text)).stream(buildRequest()));

    expect(error).toBeInstanceOf(ProviderError);
    expect(error).toMatchObject({ retryable: true });
  });

  it('maps an HTTP error before the stream starts', async () => {
    const fetchFake = respondWithText('{}', { status: 429, headers: { 'retry-after': '3' } });

    const error = await readUntilError(buildProvider(fetchFake).stream(buildRequest()));

    expect(error).toBeInstanceOf(RateLimitError);
  });

  describe('time limits (fake timers)', () => {
    it('times out when no chunk arrives within the first-chunk limit', async () => {
      vi.useFakeTimers();
      const { fetchFake } = controllableFetch();
      const reading = readUntilError(buildProvider(fetchFake).stream(buildRequest()));

      await vi.advanceTimersByTimeAsync(12_000);

      const error = await reading;
      expect(error).toBeInstanceOf(TimeoutError);
      expect((error as Error).message).toContain('no first chunk');
    });

    it('keeps a thinking model alive: reasoning chunks every 8 s reset the timers', async () => {
      vi.useFakeTimers();
      const stream = controllableFetch();
      const reading = collect(buildProvider(stream.fetchFake).stream(buildRequest()));

      for (let step = 0; step < 3; step += 1) {
        await vi.advanceTimersByTimeAsync(8_000);
        stream.push(`data: ${JSON.stringify(reasoningChunk)}\n\n`);
      }
      await vi.advanceTimersByTimeAsync(8_000);
      stream.push(sse(contentChunk('Answer', 'stop')));
      stream.end();

      expect(tokensOf(await reading)).toBe('Answer');
    });

    it('times out after too long a silence between chunks', async () => {
      vi.useFakeTimers();
      const stream = controllableFetch();
      const received: AIStreamChunk[] = [];
      const reading = readUntilError(
        buildProvider(stream.fetchFake).stream(buildRequest()),
        received,
      );

      await vi.advanceTimersByTimeAsync(1_000);
      stream.push(`data: ${JSON.stringify(contentChunk('Start'))}\n\n`);
      await vi.advanceTimersByTimeAsync(10_000);

      const error = await reading;
      expect(tokensOf(received)).toBe('Start');
      expect(error).toBeInstanceOf(TimeoutError);
      expect((error as Error).message).toContain('no chunk for');
    });

    it('times out when the whole reply runs too long', async () => {
      vi.useFakeTimers();
      const stream = controllableFetch();
      const reading = readUntilError(buildProvider(stream.fetchFake).stream(buildRequest()));

      for (let elapsed = 0; elapsed < 60_000; elapsed += 5_000) {
        stream.push(`data: ${JSON.stringify(contentChunk('.'))}\n\n`);
        await vi.advanceTimersByTimeAsync(5_000);
      }

      const error = await reading;
      expect(error).toBeInstanceOf(TimeoutError);
      expect((error as Error).message).toContain('whole reply');
    });
  });

  describe('cancelling', () => {
    it('throws AbortedError when the caller cancels mid-stream, after the tokens so far', async () => {
      const controller = new AbortController();
      const stream = controllableFetch();
      const received: AIStreamChunk[] = [];
      const reading = readUntilError(
        buildProvider(stream.fetchFake).stream(buildRequest({ signal: controller.signal })),
        received,
      );

      stream.push(`data: ${JSON.stringify(contentChunk('Part'))}\n\n`);
      await vi.waitFor(() => expect(received).toHaveLength(1));
      controller.abort();

      expect(await reading).toBeInstanceOf(AbortedError);
      expect(tokensOf(received)).toBe('Part');
    });

    it('cancels the body and leaves no timer when the reader stops early', async () => {
      vi.useFakeTimers();
      const stream = controllableFetch(`data: ${JSON.stringify(contentChunk('One'))}\n\n`);

      for await (const chunk of buildProvider(stream.fetchFake).stream(buildRequest())) {
        expect(chunk).toEqual({ type: 'token', text: 'One' });
        break;
      }

      expect(stream.wasCancelled()).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('does not call the provider when the caller already cancelled', async () => {
      const controller = new AbortController();
      controller.abort();
      const { fetchFake } = controllableFetch();

      const error = await readUntilError(
        buildProvider(fetchFake).stream(buildRequest({ signal: controller.signal })),
      );

      expect(error).toBeInstanceOf(AbortedError);
      expect(fetchFake).not.toHaveBeenCalled();
    });
  });
});
