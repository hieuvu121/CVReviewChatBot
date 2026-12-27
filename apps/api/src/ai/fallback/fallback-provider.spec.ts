import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AIProvider, AIRequest, AIStreamChunk } from '../ai-provider.js';
import {
  AbortedError,
  AIUnavailableError,
  ProviderConfigError,
  ProviderError,
  RateLimitError,
  TimeoutError,
} from '../ai-errors.js';
import { sleep } from '../retry/abortable-sleep.js';
import { FakeProvider, type FakeStep } from '../testing/fake-provider.js';
import { type ChainEntry, FallbackProvider } from './fallback-provider.js';

const userText = 'My CV says I worked at Acme';
const serverError = () => new ProviderError('gemini 503', { retryable: true });
const perDay = (retryAfter?: number) => new RateLimitError('429', { scope: 'day', retryAfter });

function buildRequest(signal: AbortSignal = new AbortController().signal): AIRequest {
  return {
    messages: [{ role: 'user', content: userText }],
    maxTokens: 100,
    temperature: 0.2,
    signal,
  };
}

function fakes(...scripts: FakeStep[][]): FakeProvider[] {
  return scripts.map((steps) => new FakeProvider(steps));
}

function chain(providers: AIProvider[]) {
  const logger = { warn: vi.fn() };
  const entries: ChainEntry[] = providers.map((provider, index) => ({
    name: `fake:model-${index + 1}`,
    provider,
  }));
  return { fallback: new FallbackProvider(entries, { logger }), logger };
}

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

/** Sends its first token after `firstTokenMs`, then `done` after `restMs` more. */
function slowStream(firstTokenMs: number, restMs: number): AIProvider {
  return {
    generate: () => Promise.reject(new Error('not used')),
    async *stream(request) {
      await sleep(firstTokenMs, request.signal);
      yield { type: 'token', text: 'Hi' };
      await sleep(restMs, request.signal);
      yield { type: 'done', meta: { provider: 'slow', model: 'm', usage: null, rateLimit: null } };
    },
  };
}

describe('FallbackProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('refuses an empty chain', () => {
    expect(() => new FallbackProvider([])).toThrow('at least one chain entry');
  });

  describe('generate', () => {
    it('moves to the next entry after a failure and logs metadata only', async () => {
      const [first, second] = fakes(
        [{ kind: 'fail', error: serverError() }],
        [{ kind: 'reply', tokens: ['OK'] }],
      );
      const { fallback, logger } = chain([first!, second!]);

      const result = await fallback.generate(buildRequest());

      expect(result.text).toBe('OK');
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(logger.warn).toHaveBeenCalledWith(
        'AI chain entry fake:model-1 failed: ProviderError: gemini 503',
      );
      expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(userText);
    });

    it('calls each entry once for config errors and per-day 429s', async () => {
      const providers = fakes(
        [{ kind: 'fail', error: new ProviderConfigError('404') }],
        [{ kind: 'fail', error: perDay() }],
        [{ kind: 'reply', tokens: ['OK'] }],
      );

      const result = await chain(providers).fallback.generate(buildRequest());

      expect(result.text).toBe('OK');
      expect(providers.map((fake) => fake.requests.length)).toEqual([1, 1, 1]);
    });

    it('says quota_exhausted when every entry hit its daily cap', async () => {
      const providers = fakes(
        [{ kind: 'fail', error: perDay(7_200) }],
        [{ kind: 'fail', error: perDay(3_600) }],
      );

      const { error } = await settle(chain(providers).fallback.generate(buildRequest()));

      expect(error).toBeInstanceOf(AIUnavailableError);
      expect(error).toMatchObject({ reason: 'quota_exhausted', retryAfter: 3_600 });
    });

    it('says temporarily_unavailable for mixed failures', async () => {
      const providers = fakes(
        [{ kind: 'fail', error: perDay(3_600) }],
        [{ kind: 'fail', error: new TimeoutError('slow') }],
      );

      const { error } = await settle(chain(providers).fallback.generate(buildRequest()));

      expect(error).toMatchObject({ reason: 'temporarily_unavailable', retryAfter: undefined });
    });

    it('stops with AbortedError when the caller cancels, without trying the next entry', async () => {
      const caller = new AbortController();
      const providers = fakes([{ kind: 'hang' }], [{ kind: 'reply', tokens: ['OK'] }]);
      const call = settle(chain(providers).fallback.generate(buildRequest(caller.signal)));

      caller.abort();

      expect((await call).error).toBeInstanceOf(AbortedError);
      expect(providers[1]!.requests).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('gives up after the 50 s whole-request deadline', async () => {
      const providers = fakes([{ kind: 'hang' }], [{ kind: 'reply', tokens: ['OK'] }]);
      const call = settle(chain(providers).fallback.generate(buildRequest()));

      await vi.advanceTimersByTimeAsync(49_999);
      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(1);

      const { error } = await call;
      expect(error).toBeInstanceOf(AIUnavailableError);
      expect(error).toMatchObject({ reason: 'temporarily_unavailable' });
      expect(providers[1]!.requests).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('rethrows an error that is not an AIError without trying the next entry', async () => {
      const bug = new TypeError('cannot read properties of undefined');
      const providers = fakes([{ kind: 'fail', error: bug }], [{ kind: 'reply', tokens: ['OK'] }]);

      const { error } = await settle(chain(providers).fallback.generate(buildRequest()));

      expect(error).toBe(bug);
      expect(providers[1]!.requests).toHaveLength(0);
    });

    it('tries the avoided entry last', async () => {
      const [first, second] = fakes(
        [{ kind: 'reply', tokens: ['from 1'] }],
        [{ kind: 'reply', tokens: ['from 2'] }],
      );

      const result = await chain([first!, second!]).fallback.generate({
        ...buildRequest(),
        avoidEntry: 'fake:model-1',
      });

      expect(result.text).toBe('from 2');
      expect(first!.requests).toHaveLength(0);
    });

    it('still uses the avoided entry when every other entry fails', async () => {
      const [first, second] = fakes(
        [{ kind: 'reply', tokens: ['from 1'] }],
        [{ kind: 'fail', error: serverError() }],
      );

      const result = await chain([first!, second!]).fallback.generate({
        ...buildRequest(),
        avoidEntry: 'fake:model-1',
      });

      expect(result.text).toBe('from 1');
    });

    it('passes the deadline signal down, not the caller signal', async () => {
      const caller = new AbortController();
      const [only] = fakes([{ kind: 'reply', tokens: ['OK'] }]);

      await chain([only!]).fallback.generate(buildRequest(caller.signal));

      expect(only!.requests[0]!.signal).not.toBe(caller.signal);
    });
  });

  describe('stream', () => {
    it('falls back when an entry fails before the first token', async () => {
      const providers = fakes(
        [{ kind: 'fail', error: serverError() }],
        [{ kind: 'reply', tokens: ['Hel', 'lo'] }],
      );

      const chunks = await collect(chain(providers).fallback.stream(buildRequest()));

      expect(chunks.map((chunk) => chunk.type)).toEqual(['token', 'token', 'done']);
    });

    it('rethrows the original error after a token, without trying the next entry', async () => {
      const midStream = serverError();
      const providers = fakes(
        [{ kind: 'failMidStream', tokens: ['Part'], error: midStream }],
        [{ kind: 'reply', tokens: ['OK'] }],
      );
      const chunks: AIStreamChunk[] = [];

      const { error } = await settle(
        collect(chain(providers).fallback.stream(buildRequest()), chunks),
      );

      expect(error).toBe(midStream);
      expect(chunks).toEqual([{ type: 'token', text: 'Part' }]);
      expect(providers[1]!.requests).toHaveLength(0);
    });

    it('gives up when no token arrives within 25 s', async () => {
      const providers = fakes([{ kind: 'hang' }]);
      const call = settle(collect(chain(providers).fallback.stream(buildRequest())));

      await vi.advanceTimersByTimeAsync(25_000);

      expect((await call).error).toMatchObject({ reason: 'temporarily_unavailable' });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('lets the stream run past 25 s once the first token has arrived', async () => {
      const call = settle(
        collect(chain([slowStream(20_000, 20_000)]).fallback.stream(buildRequest())),
      );

      await vi.advanceTimersByTimeAsync(40_000);

      const { value } = await call;
      expect(value?.map((chunk) => chunk.type)).toEqual(['token', 'done']);
    });

    it('says quota_exhausted when every entry hit its daily cap', async () => {
      const providers = fakes(
        [{ kind: 'fail', error: perDay() }],
        [{ kind: 'fail', error: perDay() }],
      );

      const { error } = await settle(collect(chain(providers).fallback.stream(buildRequest())));

      expect(error).toMatchObject({ reason: 'quota_exhausted', retryAfter: undefined });
    });
  });
});
