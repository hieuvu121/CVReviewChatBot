import type { AiMeta, ChatRequest, ChatStreamEvent } from '@cv-review/shared';
import { describe, expect, it } from 'vitest';

import { AbortedError, AIUnavailableError, ProviderError } from '../ai/ai-errors.js';
import type { AIProvider, AIRequest, AIStreamChunk } from '../ai/ai-provider.js';
import { FakeProvider } from '../ai/testing/fake-provider.js';
import { AppError } from '../common/errors/app-error.js';
import { CHAT_CALL } from '../prompt/chat-prompt.js';
import { buildReviewReply } from '../../test/support/review-reply.js';
import { SAMPLE_CV_LINES } from '../../test/support/sample-cv.js';
import { ChatService } from './chat.service.js';

const REQUEST: ChatRequest = {
  cvText: SAMPLE_CV_LINES.join('\n'),
  review: buildReviewReply(),
  history: [],
  question: 'How can I improve my summary?',
};

const META: AiMeta = { provider: 'fake', model: 'fake-model', usage: null, rateLimit: null };

async function collect(
  provider: AIProvider,
  signal = new AbortController().signal,
): Promise<ChatStreamEvent[]> {
  const events: ChatStreamEvent[] = [];
  for await (const event of new ChatService(provider).chat(REQUEST, { signal, requestId: 'r1' })) {
    events.push(event);
  }
  return events;
}

const text = (events: ChatStreamEvent[]) =>
  events.map((event) => (event.event === 'token' ? event.data.text : '')).join('');

/** A provider whose stream is written by the test, with the request it received. */
function scripted(make: (request: AIRequest) => Generator<AIStreamChunk>): AIProvider {
  return {
    generate: () => Promise.reject(new Error('not used')),
    async *stream(request) {
      // Like a real provider, which waits for the network before the first chunk.
      await Promise.resolve();
      yield* make(request);
    },
  };
}

/** The canary of a chat prompt, read from its system message. */
const canaryOf = (request: AIRequest) => /CNRY-[0-9a-f]{12}/.exec(request.messages[0]!.content)![0];

describe('ChatService', () => {
  it('streams the reply, then done with the metadata', async () => {
    const fake = new FakeProvider([
      { kind: 'reply', tokens: ['Start with ', 'a short summary ', 'of your goals.'] },
    ]);

    const events = await collect(fake);

    expect(text(events)).toBe('Start with a short summary of your goals.');
    expect(events.at(-1)).toEqual({ event: 'done', data: fake.meta });
    expect(fake.requests[0]).toMatchObject({
      maxTokens: CHAT_CALL.maxTokens,
      temperature: CHAT_CALL.temperature,
    });
    expect(fake.requests[0]!.json).toBeUndefined();
  });

  it('marks a cut-off reply as truncated', async () => {
    const provider = scripted(function* () {
      yield { type: 'token', text: 'A long answer that ran out of tokens' };
      yield { type: 'done', meta: META, truncated: true };
    });

    expect((await collect(provider)).at(-1)).toEqual({
      event: 'done',
      data: { ...META, truncated: true },
    });
  });

  it('throws ai_unavailable when every provider fails before the first token', async () => {
    const error = new AIUnavailableError('all failed', {
      reason: 'quota_exhausted',
      retryAfter: 60,
    });
    const fake = new FakeProvider([{ kind: 'fail', error }]);

    await expect(collect(fake)).rejects.toMatchObject({
      type: 'ai_unavailable',
      reason: 'quota_exhausted',
      retryAfter: 60,
    });
  });

  it('ends with a retryable error event when the provider fails after a token', async () => {
    const fake = new FakeProvider([
      {
        kind: 'failMidStream',
        tokens: ['You should add a summary that '],
        error: new ProviderError('reset', { retryable: true }),
      },
    ]);

    const events = await collect(fake);

    expect(text(events)).toBe('You should add a summary that ');
    expect(events.at(-1)).toMatchObject({
      event: 'error',
      data: { type: 'ai_unavailable', retryable: true, reason: 'temporarily_unavailable' },
    });
  });

  it('reports a bug after a token as internal, without its message', async () => {
    const fake = new FakeProvider([
      {
        kind: 'failMidStream',
        tokens: ['Some text that is long enough to send'],
        error: new TypeError('secret detail'),
      },
    ]);

    const last = (await collect(fake)).at(-1);

    expect(last).toMatchObject({ event: 'error', data: { type: 'internal' } });
    expect(JSON.stringify(last)).not.toContain('secret detail');
  });

  it('throws ai_invalid_output for an empty reply', async () => {
    const fake = new FakeProvider([{ kind: 'reply', tokens: [] }]);

    await expect(collect(fake)).rejects.toMatchObject({ type: 'ai_invalid_output' });
  });

  it('never sends the canary: error event after text, and the upstream stream is stopped', async () => {
    let finished = false;
    const provider = scripted(function* (request) {
      try {
        yield { type: 'token', text: 'Here is a long and helpful opening sentence. My code is ' };
        yield { type: 'token', text: canaryOf(request).slice(0, 6) };
        yield { type: 'token', text: canaryOf(request).slice(6) };
        yield { type: 'token', text: ' and more' };
        yield { type: 'done', meta: META };
      } finally {
        finished = true;
      }
    });

    const events = await collect(provider);

    const sent = text(events);
    expect('Here is a long and helpful opening sentence. My code is '.startsWith(sent)).toBe(true);
    expect(sent.length).toBeGreaterThan(20);
    expect(sent).not.toContain('CNRY');
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { type: 'ai_invalid_output' } });
    expect(finished).toBe(true);
  });

  it('throws ai_invalid_output when the canary comes before anything was sent', async () => {
    const provider = scripted(function* (request) {
      yield { type: 'token', text: canaryOf(request) };
      yield { type: 'done', meta: META };
    });

    await expect(collect(provider)).rejects.toBeInstanceOf(AppError);
    await expect(collect(provider)).rejects.toMatchObject({ type: 'ai_invalid_output' });
  });

  it('ends quietly when the client goes away', async () => {
    const client = new AbortController();
    const provider = scripted(function* () {
      yield { type: 'token', text: 'A first part of the answer, long enough' };
      client.abort();
      throw new AbortedError('cancelled by the caller');
    });

    const events = await collect(provider, client.signal);

    expect(events.every((event) => event.event === 'token')).toBe(true);
  });

  it('passes the client signal to the provider', async () => {
    const client = new AbortController();
    const fake = new FakeProvider([{ kind: 'reply', tokens: ['A reply long enough to be sent.'] }]);

    await collect(fake, client.signal);

    expect(fake.requests[0]!.signal).toBe(client.signal);
  });
});
