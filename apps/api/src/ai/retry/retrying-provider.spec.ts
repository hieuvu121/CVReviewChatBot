import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AIProvider, AIRequest, AIStreamChunk } from '../ai-provider.js';
import { AbortedError, ProviderConfigError, ProviderError, RateLimitError } from '../ai-errors.js';
import { FakeProvider } from '../testing/fake-provider.js';
import { sleep } from './abortable-sleep.js';
import { RetryingProvider } from './retrying-provider.js';

const serverError = () => new ProviderError('503', { retryable: true });

function buildRequest(signal: AbortSignal = new AbortController().signal): AIRequest {
  return { messages: [{ role: 'user', content: 'Hi' }], maxTokens: 100, temperature: 0.2, signal };
}

/** random() = 0.5 → every backoff is 1,500 ms. */
function retrying(inner: AIProvider): RetryingProvider {
  return new RetryingProvider(inner, { random: () => 0.5 });
}

/** Settles a promise without an unhandled rejection while timers are advanced. */
function settle<T>(promise: Promise<T>): Promise<{ value?: T; error?: unknown }> {
  return promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
}

async function collect(stream: AsyncIterable<AIStreamChunk>, into: AIStreamChunk[] = []) {
  for await (const chunk of stream) {
    into.push(chunk);
  }
  return into;
}

describe('RetryingProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('generate', () => {
    it('retries a 503 once after the backoff and returns the reply', async () => {
      const fake = new FakeProvider([
        { kind: 'fail', error: serverError() },
        { kind: 'reply', tokens: ['OK'] },
      ]);
      const call = settle(retrying(fake).generate(buildRequest()));

      await vi.advanceTimersByTimeAsync(1_499);
      expect(fake.requests).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);

      expect((await call).value?.text).toBe('OK');
      expect(fake.requests).toHaveLength(2);
    });

    it('waits exactly Retry-After for a short per-minute 429', async () => {
      const fake = new FakeProvider([
        { kind: 'fail', error: new RateLimitError('429', { scope: 'minute', retryAfter: 3 }) },
        { kind: 'reply', tokens: ['OK'] },
      ]);
      const call = settle(retrying(fake).generate(buildRequest()));

      await vi.advanceTimersByTimeAsync(2_999);
      expect(fake.requests).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);

      expect((await call).value?.text).toBe('OK');
    });

    it.each([
      ['a per-day 429', new RateLimitError('429', { scope: 'day' })],
      ['a config error', new ProviderConfigError('404')],
    ])('passes %s on at once, with a single attempt', async (_name, error) => {
      const fake = new FakeProvider([{ kind: 'fail', error }]);

      await expect(retrying(fake).generate(buildRequest())).rejects.toBe(error);
      expect(fake.requests).toHaveLength(1);
    });

    it('throws the second error when the retry fails too', async () => {
      const second = serverError();
      const fake = new FakeProvider([
        { kind: 'fail', error: serverError() },
        { kind: 'fail', error: second },
      ]);
      const call = settle(retrying(fake).generate(buildRequest()));

      await vi.advanceTimersByTimeAsync(1_500);

      expect((await call).error).toBe(second);
      expect(fake.requests).toHaveLength(2);
    });

    it('does not retry when a slow first attempt used up the budget', async () => {
      const slowFailure: AIProvider = {
        generate: async () => {
          await sleep(9_000, new AbortController().signal);
          throw serverError();
        },
        stream: () => {
          throw new Error('not used');
        },
      };
      const spy = vi.spyOn(slowFailure, 'generate');
      const call = settle(retrying(slowFailure).generate(buildRequest()));

      await vi.advanceTimersByTimeAsync(9_000);

      expect((await call).error).toBeInstanceOf(ProviderError);
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('stops at once with AbortedError when the caller cancels during the wait', async () => {
      const controller = new AbortController();
      const fake = new FakeProvider([{ kind: 'fail', error: serverError() }]);
      const call = settle(retrying(fake).generate(buildRequest(controller.signal)));

      await vi.advanceTimersByTimeAsync(500);
      controller.abort();

      expect((await call).error).toBeInstanceOf(AbortedError);
      expect(fake.requests).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('stream', () => {
    it('retries a failure that happens before the first token', async () => {
      const fake = new FakeProvider([
        { kind: 'fail', error: serverError() },
        { kind: 'reply', tokens: ['Hel', 'lo'] },
      ]);
      const reading = settle(collect(retrying(fake).stream(buildRequest())));

      await vi.advanceTimersByTimeAsync(1_500);

      const chunks = (await reading).value ?? [];
      expect(chunks.map((chunk) => chunk.type)).toEqual(['token', 'token', 'done']);
      expect(fake.requests).toHaveLength(2);
    });

    it('never retries after a token was sent, and keeps the tokens', async () => {
      const error = serverError();
      const fake = new FakeProvider([
        { kind: 'failMidStream', tokens: ['Part'], error },
        { kind: 'reply', tokens: ['unused'] },
      ]);
      const received: AIStreamChunk[] = [];

      const result = await settle(collect(retrying(fake).stream(buildRequest()), received));

      expect(result.error).toBe(error);
      expect(received).toEqual([{ type: 'token', text: 'Part' }]);
      expect(fake.requests).toHaveLength(1);
    });

    it('passes a per-day 429 on at once', async () => {
      const error = new RateLimitError('429', { scope: 'day' });
      const fake = new FakeProvider([{ kind: 'fail', error }]);

      await expect(collect(retrying(fake).stream(buildRequest()))).rejects.toBe(error);
      expect(fake.requests).toHaveLength(1);
    });
  });
});
