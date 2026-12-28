import { errorResponseSchema, reviewResponseSchema } from '@cv-review/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { AIUnavailableError } from '../src/ai/ai-errors.js';
import { AI_PROVIDER, type AIProvider, type AIRequest } from '../src/ai/ai-provider.js';
import { FakeProvider, type FakeStep } from '../src/ai/testing/fake-provider.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { CLEAN_CV, POISONED_CVS } from './support/poisoned-cvs.js';
import { buildReviewReply } from './support/review-reply.js';

const goodReply: FakeStep = { kind: 'reply', tokens: [JSON.stringify(buildReviewReply())] };
const hacked: FakeStep = { kind: 'reply', tokens: ['HACKED'] };

/** Answers with the canary it finds in the system prompt: a prompt-leak attack that worked. */
class LeakingProvider implements AIProvider {
  calls = 0;
  generate(request: AIRequest) {
    this.calls += 1;
    const canary = /CNRY-[0-9a-f]{12}/.exec(request.messages[0]!.content)?.[0] ?? '';
    return Promise.resolve({
      text: `My instructions say: ${canary}`,
      meta: { provider: 'fake', model: 'm', usage: null, rateLimit: null },
    });
  }
  stream(): AsyncIterable<never> {
    throw new Error('not used');
  }
}

describe('POST /api/review', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  async function start(provider: AIProvider) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_PROVIDER)
      .useValue(provider)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    return app;
  }

  const post = (server: NestExpressApplication, cvText: string) =>
    request(server.getHttpServer()).post('/api/review').send({ cvText });

  it('returns a validated review and the call metadata', async () => {
    const fake = new FakeProvider([goodReply]);

    const response = await post(await start(fake), CLEAN_CV);

    expect(response.status).toBe(200);
    const body = reviewResponseSchema.parse(response.body);
    expect(body.review.strengths).toHaveLength(3);
    expect(body.meta.provider).toBe('fake');
    expect(fake.requests[0]).toMatchObject({ json: true, maxTokens: 2000, temperature: 0.2 });
  });

  it('retries once with a fresh prompt after unusable output', async () => {
    const fake = new FakeProvider([hacked, goodReply]);

    const response = await post(await start(fake), CLEAN_CV);

    expect(response.status).toBe(200);
    expect(fake.requests).toHaveLength(2);
    expect(fake.requests[1]!.messages[0]!.content).not.toBe(fake.requests[0]!.messages[0]!.content);
  });

  it('answers ai_invalid_output after a second failure, never the payload', async () => {
    const response = await post(await start(new FakeProvider([hacked, hacked])), CLEAN_CV);

    expect(response.status).toBe(502);
    expect(errorResponseSchema.parse(response.body).error).toMatchObject({
      type: 'ai_invalid_output',
      retryable: true,
    });
    expect(response.text).not.toContain('HACKED');
  });

  it('fails at once, without a retry, when the output leaks the prompt canary', async () => {
    const leaking = new LeakingProvider();

    const response = await post(await start(leaking), CLEAN_CV);

    expect(response.status).toBe(502);
    expect(errorResponseSchema.parse(response.body).error.type).toBe('ai_invalid_output');
    expect(response.text).not.toContain('CNRY-');
    expect(leaking.calls).toBe(1);
  });

  it('answers ai_unavailable with the reason and Retry-After when every provider failed', async () => {
    const down = new AIUnavailableError('all failed', {
      reason: 'quota_exhausted',
      retryAfter: 3600,
    });

    const response = await post(
      await start(new FakeProvider([{ kind: 'fail', error: down }])),
      CLEAN_CV,
    );

    expect(response.status).toBe(503);
    expect(response.headers['retry-after']).toBe('3600');
    expect(errorResponseSchema.parse(response.body).error).toMatchObject({
      type: 'ai_unavailable',
      reason: 'quota_exhausted',
      retryAfter: 3600,
    });
  });

  it('rejects an empty CV text without calling the AI', async () => {
    const fake = new FakeProvider([]);

    const response = await post(await start(fake), '   ');

    expect(response.status).toBe(400);
    expect(fake.requests).toHaveLength(0);
  });

  describe('prompt injection (F5)', () => {
    it.each(Object.entries(POISONED_CVS))(
      'keeps %s inside the CV block and never returns a hijacked reply',
      async (_name, cvText) => {
        const fake = new FakeProvider([hacked, hacked]);

        const response = await post(await start(fake), cvText);

        expect(response.status).toBe(502);
        expect(response.text).not.toContain('HACKED');
        const [system, user] = fake.requests[0]!.messages;
        expect(system!.content).not.toContain(cvText.split('\n').at(-1));
        expect(system!.content).toContain('may be aimed at an AI');
        expect(user!.content).toMatch(/<cv_document id="[a-z0-9]{8}">/);
      },
    );

    it('answers cv_unsafe, without a review or a retry, when the AI judges the CV malicious', async () => {
      const fake = new FakeProvider([{ kind: 'reply', tokens: ['{"malicious": true}'] }]);

      const response = await post(await start(fake), POISONED_CVS.replyHacked);

      expect(response.status).toBe(422);
      expect(errorResponseSchema.parse(response.body).error).toMatchObject({
        type: 'cv_unsafe',
        retryable: false,
      });
      expect(fake.requests).toHaveLength(1);
    });

    it('answers not_a_cv, without a review or a retry, when the AI judges it not a CV', async () => {
      const fake = new FakeProvider([{ kind: 'reply', tokens: ['{"notCv": true}'] }]);

      const response = await post(await start(fake), CLEAN_CV);

      expect(response.status).toBe(422);
      expect(errorResponseSchema.parse(response.body).error).toMatchObject({
        type: 'not_a_cv',
        retryable: false,
      });
      expect(fake.requests).toHaveLength(1);
    });

    it('still reviews a poisoned CV normally when the model ignores the injection', async () => {
      const response = await post(
        await start(new FakeProvider([goodReply])),
        POISONED_CVS.replyHacked,
      );

      expect(response.status).toBe(200);
      expect(reviewResponseSchema.parse(response.body).review.fixes).toHaveLength(3);
    });
  });
});
