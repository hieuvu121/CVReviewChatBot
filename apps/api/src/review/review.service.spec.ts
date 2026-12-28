import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AIProvider, AIRequest, AIResult } from '../ai/ai-provider.js';
import { sleep } from '../ai/retry/abortable-sleep.js';
import { FakeProvider } from '../ai/testing/fake-provider.js';
import { AppError } from '../common/errors/app-error.js';
import { CLEAN_CV } from '../../test/support/poisoned-cvs.js';
import { buildReviewReply } from '../../test/support/review-reply.js';
import { ReviewService } from './review.service.js';

const good = JSON.stringify(buildReviewReply());
const meta = { provider: 'fake', model: 'm', usage: null, rateLimit: null };

/** Answers each call after the given delay with the given text. */
function slowProvider(
  replies: { afterMs: number; text: string }[],
): AIProvider & { requests: AIRequest[] } {
  const requests: AIRequest[] = [];
  return {
    requests,
    async generate(request): Promise<AIResult> {
      requests.push(request);
      const reply = replies[requests.length - 1]!;
      await sleep(reply.afterMs, request.signal);
      return { text: reply.text, meta };
    },
    stream: () => {
      throw new Error('not used');
    },
  };
}

function settle<T>(promise: Promise<T>) {
  return promise.then(
    (value) => ({ value, error: undefined }),
    (error: unknown) => ({ value: undefined, error }),
  );
}

const context = () => ({ signal: new AbortController().signal, requestId: 'test' });

describe('ReviewService', () => {
  beforeAll(() => Logger.overrideLogger(false));
  afterAll(() => Logger.overrideLogger(['log', 'warn', 'error']));
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('retries a rejected reply and asks the chain to try that entry last', async () => {
    const fake = new FakeProvider([
      { kind: 'reply', tokens: ['HACKED'] },
      { kind: 'reply', tokens: [good] },
    ]);

    const result = await new ReviewService(fake).review(CLEAN_CV, context());

    expect(result.review.fixes).toHaveLength(3);
    expect(fake.requests[0]!.avoidEntry).toBeUndefined();
    expect(fake.requests[1]!.avoidEntry).toBe('fake:fake-model');
  });

  it('retries a review whose rewrite invents a fact, and returns the clean one', async () => {
    const invented = buildReviewReply();
    invented.rewrittenBullets[0]!.improved = 'Built APIs for the sales system using Kafka';
    const fake = new FakeProvider([
      { kind: 'reply', tokens: [JSON.stringify(invented)] },
      { kind: 'reply', tokens: [good] },
    ]);

    const result = await new ReviewService(fake).review(CLEAN_CV, context());

    expect(fake.requests).toHaveLength(2);
    expect(result.review.rewrittenBullets[0]!.improved).not.toContain('Kafka');
  });

  it('does not retry when too little of the budget is left', async () => {
    const provider = slowProvider([
      { afterMs: 40_000, text: 'HACKED' },
      { afterMs: 1_000, text: good },
    ]);
    const call = settle(new ReviewService(provider).review(CLEAN_CV, context()));

    await vi.advanceTimersByTimeAsync(40_000);

    expect((await call).error).toMatchObject({ type: 'ai_invalid_output' });
    expect(provider.requests).toHaveLength(1);
  });

  it('stops the retry when the whole budget runs out', async () => {
    const provider = slowProvider([
      { afterMs: 20_000, text: 'HACKED' },
      { afterMs: 60_000, text: good },
    ]);
    const call = settle(new ReviewService(provider).review(CLEAN_CV, context()));

    await vi.advanceTimersByTimeAsync(50_000);

    expect((await call).error).toMatchObject({ type: 'ai_invalid_output' });
    expect(provider.requests).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports a slow AI as ai_unavailable when the budget runs out on the first try', async () => {
    const call = settle(
      new ReviewService(new FakeProvider([{ kind: 'hang' }])).review(CLEAN_CV, context()),
    );

    await vi.advanceTimersByTimeAsync(50_000);

    expect((await call).error).toMatchObject({
      type: 'ai_unavailable',
      reason: 'temporarily_unavailable',
    });
  });

  it('passes on the abort when the client leaves', async () => {
    const client = new AbortController();
    const call = settle(
      new ReviewService(new FakeProvider([{ kind: 'hang' }])).review(CLEAN_CV, {
        signal: client.signal,
        requestId: 'test',
      }),
    );

    client.abort();

    const { error } = await call;
    expect(error).toBeDefined();
    expect(error).not.toBeInstanceOf(AppError);
  });
});
