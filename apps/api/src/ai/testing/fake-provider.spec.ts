import { describe, expect, it } from 'vitest';

import type { AIRequest, AIStreamChunk } from '../ai-provider.js';
import { ProviderError, RateLimitError } from '../ai-errors.js';
import { FakeProvider } from './fake-provider.js';

function buildRequest(signal: AbortSignal = new AbortController().signal): AIRequest {
  return {
    messages: [{ role: 'user', content: 'Hello' }],
    maxTokens: 100,
    temperature: 0.2,
    signal,
  };
}

async function collect(stream: AsyncIterable<AIStreamChunk>): Promise<AIStreamChunk[]> {
  const chunks: AIStreamChunk[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return chunks;
}

describe('FakeProvider', () => {
  it('follows the script in order: a 429, then a reply', async () => {
    const rateLimit = new RateLimitError('fake 429', { scope: 'minute', retryAfter: 2 });
    const provider = new FakeProvider([
      { kind: 'fail', error: rateLimit },
      { kind: 'reply', tokens: ['Good ', 'CV.'] },
    ]);

    await expect(provider.generate(buildRequest())).rejects.toBe(rateLimit);
    await expect(provider.generate(buildRequest())).resolves.toEqual({
      text: 'Good CV.',
      meta: { provider: 'fake', model: 'fake-model', usage: null, rateLimit: null },
    });
    expect(provider.requests).toHaveLength(2);
  });

  it('streams tokens, then one done chunk', async () => {
    const provider = new FakeProvider([{ kind: 'reply', tokens: ['A', 'B'] }], {
      provider: 'groq',
      model: 'gpt-oss-20b',
    });

    expect(await collect(provider.stream(buildRequest()))).toEqual([
      { type: 'token', text: 'A' },
      { type: 'token', text: 'B' },
      {
        type: 'done',
        meta: { provider: 'groq', model: 'gpt-oss-20b', usage: null, rateLimit: null },
      },
    ]);
  });

  it('fails a stream after some tokens', async () => {
    const error = new ProviderError('stream cut', { retryable: true });
    const provider = new FakeProvider([{ kind: 'failMidStream', tokens: ['A'], error }]);
    const received: AIStreamChunk[] = [];

    const reading = (async () => {
      for await (const chunk of provider.stream(buildRequest())) {
        received.push(chunk);
      }
    })();

    await expect(reading).rejects.toBe(error);
    expect(received).toEqual([{ type: 'token', text: 'A' }]);
  });

  it('hangs until the signal aborts, then rejects with its reason', async () => {
    const controller = new AbortController();
    const provider = new FakeProvider([{ kind: 'hang' }]);
    const reason = new Error('time is up');

    const call = provider.generate(buildRequest(controller.signal));
    controller.abort(reason);

    await expect(call).rejects.toBe(reason);
  });

  it('throws when the script runs out, so a test cannot pass by accident', async () => {
    const provider = new FakeProvider([]);

    await expect(provider.generate(buildRequest())).rejects.toThrow('no scripted step left');
  });
});
