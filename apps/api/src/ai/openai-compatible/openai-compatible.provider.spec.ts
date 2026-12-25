import { describe, expect, it, vi } from 'vitest';

import type { AIRequest } from '../ai-provider.js';
import { AbortedError, ProviderError, TimeoutError } from '../ai-errors.js';
import {
  OpenAICompatibleProvider,
  type OpenAICompatibleConfig,
} from './openai-compatible.provider.js';

const okBody = {
  choices: [{ message: { content: 'Looks good.' }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 10, completion_tokens: 3, total_tokens: 13 },
};

function buildRequest(overrides: Partial<AIRequest> = {}): AIRequest {
  return {
    messages: [{ role: 'user', content: 'Review this CV' }],
    maxTokens: 2000,
    temperature: 0.2,
    signal: new AbortController().signal,
    ...overrides,
  };
}

function buildProvider(fetchFake: typeof fetch, config: Partial<OpenAICompatibleConfig> = {}) {
  return new OpenAICompatibleProvider({
    provider: 'groq',
    model: 'openai/gpt-oss-20b',
    baseUrl: 'https://api.example.test/v1/',
    apiKey: 'test-key',
    fetch: fetchFake,
    now: () => new Date('2026-12-25T10:00:00.000Z'),
    ...config,
  });
}

function respondWith(body: unknown, init: ResponseInit = {}) {
  return vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, init)));
}

/** A fetch that never answers, and rejects once its signal aborts, like the real one. */
function hangingFetch() {
  return vi.fn<typeof fetch>(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
}

function sentBody(fetchFake: ReturnType<typeof vi.fn<typeof fetch>>): Record<string, unknown> {
  const init = fetchFake.mock.calls[0]?.[1];
  return JSON.parse(typeof init?.body === 'string' ? init.body : '') as Record<string, unknown>;
}

describe('OpenAICompatibleProvider.generate', () => {
  it('posts the common fields to /chat/completions with the key', async () => {
    const fetchFake = respondWith(okBody);

    await buildProvider(fetchFake).generate(buildRequest());

    const [url, init] = fetchFake.mock.calls[0] ?? [];
    expect(url).toBe('https://api.example.test/v1/chat/completions');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-key');
    expect(sentBody(fetchFake)).toEqual({
      model: 'openai/gpt-oss-20b',
      messages: [{ role: 'user', content: 'Review this CV' }],
      max_tokens: 2000,
      temperature: 0.2,
      stream: false,
    });
  });

  it('asks for JSON only when the request does', async () => {
    const fetchFake = respondWith(okBody);

    await buildProvider(fetchFake).generate(buildRequest({ json: true }));

    expect(sentBody(fetchFake)).toMatchObject({ response_format: { type: 'json_object' } });
  });

  it('adds extraParams but never lets them override the common fields', async () => {
    const fetchFake = respondWith(okBody);
    const extraParams = { reasoning_effort: 'low', model: 'other-model', max_tokens: 99999 };

    await buildProvider(fetchFake, { extraParams }).generate(buildRequest());

    expect(sentBody(fetchFake)).toMatchObject({
      reasoning_effort: 'low',
      model: 'openai/gpt-oss-20b',
      max_tokens: 2000,
    });
  });

  it('returns the text with usage and rate-limit metadata', async () => {
    const fetchFake = respondWith(okBody, {
      headers: { 'x-ratelimit-remaining-requests': '42', 'x-ratelimit-reset-tokens': '2s' },
    });

    const result = await buildProvider(fetchFake).generate(buildRequest());

    expect(result).toEqual({
      text: 'Looks good.',
      meta: {
        provider: 'groq',
        model: 'openai/gpt-oss-20b',
        usage: { inputTokens: 10, outputTokens: 3, totalTokens: 13 },
        rateLimit: { remainingRequests: 42, resetTokensAt: '2026-12-25T10:00:02.000Z' },
      },
    });
  });

  it('rejects a body that is not JSON as non-retryable', async () => {
    const fetchFake = vi.fn<typeof fetch>(() => Promise.resolve(new Response('<html>')));

    await expect(buildProvider(fetchFake).generate(buildRequest())).rejects.toMatchObject({
      name: 'ProviderError',
      retryable: false,
    });
  });

  it('maps an HTTP error through toHttpError', async () => {
    const fetchFake = respondWith({ error: 'down' }, { status: 503 });

    await expect(buildProvider(fetchFake).generate(buildRequest())).rejects.toMatchObject({
      name: 'ProviderError',
      retryable: true,
    });
  });

  it('maps a 429 using the response headers', async () => {
    const fetchFake = respondWith({}, { status: 429, headers: { 'retry-after': '3' } });

    await expect(buildProvider(fetchFake).generate(buildRequest())).rejects.toMatchObject({
      name: 'RateLimitError',
      scope: 'minute',
      retryAfter: 3,
    });
  });

  it('reports a timeout while reading the error body as TimeoutError', async () => {
    const neverEndingBody = (signal: AbortSignal | null | undefined) =>
      new ReadableStream<Uint8Array>({
        start(controller) {
          signal?.addEventListener('abort', () => controller.error(new Error('aborted')));
        },
      });
    const fetchFake = vi.fn<typeof fetch>((_url, init) =>
      Promise.resolve(new Response(neverEndingBody(init?.signal), { status: 500 })),
    );

    await expect(
      buildProvider(fetchFake, { generateTimeoutMs: 20 }).generate(buildRequest()),
    ).rejects.toBeInstanceOf(TimeoutError);
  });

  it('wraps a network failure in a retryable ProviderError', async () => {
    const fetchFake = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('fetch failed')));

    await expect(buildProvider(fetchFake).generate(buildRequest())).rejects.toMatchObject({
      name: 'ProviderError',
      retryable: true,
    });
  });

  it('throws TimeoutError when the provider takes longer than the per-attempt limit', async () => {
    const provider = buildProvider(hangingFetch(), { generateTimeoutMs: 20 });

    await expect(provider.generate(buildRequest())).rejects.toBeInstanceOf(TimeoutError);
  });

  it('throws AbortedError, not TimeoutError, when the caller cancels', async () => {
    const controller = new AbortController();
    const provider = buildProvider(hangingFetch(), { generateTimeoutMs: 5_000 });

    const call = provider.generate(buildRequest({ signal: controller.signal }));
    controller.abort();

    await expect(call).rejects.toBeInstanceOf(AbortedError);
  });

  it('does not call the provider at all when the caller already cancelled', async () => {
    const fetchFake = hangingFetch();
    const controller = new AbortController();
    controller.abort();

    await expect(
      buildProvider(fetchFake).generate(buildRequest({ signal: controller.signal })),
    ).rejects.toBeInstanceOf(AbortedError);
    expect(fetchFake).not.toHaveBeenCalled();
  });

  it('keeps errors from the response check as they are', async () => {
    const fetchFake = respondWith({
      choices: [{ message: { content: 'cut' }, finish_reason: 'length' }],
    });

    await expect(buildProvider(fetchFake).generate(buildRequest())).rejects.toThrow(ProviderError);
  });
});
