import { errorResponseSchema } from '@cv-review/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { AI_PROVIDER } from '../src/ai/ai-provider.js';
import { FakeProvider } from '../src/ai/testing/fake-provider.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { buildPdf } from './support/build-pdf.js';
import { buildReviewReply } from './support/review-reply.js';
import { SAMPLE_CV_LINES } from './support/sample-cv.js';

const CV_TEXT = SAMPLE_CV_LINES.join('\n');

describe('per-IP rate limit', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  async function start(fake: FakeProvider) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_PROVIDER)
      .useValue(fake)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    return app.getHttpServer();
  }

  it('shares 5 AI requests a minute between review and chat, then answers 429 before the AI', async () => {
    const review = { kind: 'reply' as const, tokens: [JSON.stringify(buildReviewReply())] };
    const answer = { kind: 'reply' as const, tokens: ['A short answer about your CV.'] };
    const fake = new FakeProvider([review, review, review, answer, answer]);
    const server = await start(fake);
    const chatBody = { cvText: CV_TEXT, review: buildReviewReply(), history: [], question: 'Hi?' };

    for (let index = 0; index < 3; index += 1) {
      expect((await request(server).post('/api/review').send({ cvText: CV_TEXT })).status).toBe(
        200,
      );
    }
    for (let index = 0; index < 2; index += 1) {
      expect((await request(server).post('/api/chat').send(chatBody).buffer(true)).status).toBe(
        200,
      );
    }
    const limited = await request(server).post('/api/chat').send(chatBody);

    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(errorResponseSchema.parse(limited.body).error).toMatchObject({
      type: 'rate_limited',
      retryable: true,
      message: 'Too many requests. Please wait a minute and try again.',
    });
    expect(fake.requests).toHaveLength(5);
    expect((await request(server).post('/api/review').send({ cvText: CV_TEXT })).status).toBe(429);
  });

  it('allows 10 uploads a minute, then refuses the 11th before reading it', async () => {
    const server = await start(new FakeProvider([]));
    const pdf = buildPdf([SAMPLE_CV_LINES]);
    const upload = () => request(server).post('/api/cv/extract').attach('file', pdf, 'cv.pdf');

    for (let index = 0; index < 10; index += 1) {
      expect((await upload()).status).toBe(200);
    }
    const limited = await upload();

    expect(limited.status).toBe(429);
    expect(limited.body).toMatchObject({ error: { type: 'rate_limited' } });
  });

  it('does not count uploads against the AI limit', async () => {
    const review = { kind: 'reply' as const, tokens: [JSON.stringify(buildReviewReply())] };
    const server = await start(new FakeProvider([review]));
    const pdf = buildPdf([SAMPLE_CV_LINES]);
    for (let index = 0; index < 6; index += 1) {
      await request(server).post('/api/cv/extract').attach('file', pdf, 'cv.pdf');
    }

    expect((await request(server).post('/api/review').send({ cvText: CV_TEXT })).status).toBe(200);
  });
});
