import {
  LIMITS,
  chatRequestSchema,
  errorResponseSchema,
  type ChatRequest,
} from '@cv-review/shared';
import { Body, Controller, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { JSON_BODY_LIMIT_BYTES } from '../src/common/http/body-limit.js';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe.js';

/** Accepts a chat request and reports how much text arrived; exists only in this test. */
@Controller('test')
class ChatSizeTestController {
  @Post('chat-size')
  measure(@Body(new ZodValidationPipe(chatRequestSchema)) body: ChatRequest) {
    return { historyMessages: body.history.length, cvTextChars: body.cvText.length };
  }
}

/**
 * The worst case for JSON size: a control character, which JSON escapes as
 * `\u0001` (6 bytes). Surrounded by letters so trimming keeps the length.
 */
function worstCaseText(length: number): string {
  return `a${'\u0001'.repeat(length - 2)}a`;
}

/** A chat request where every field is at its maximum allowed size. */
function buildLargestChatRequest(): ChatRequest {
  const { review } = LIMITS;
  const point = {
    title: worstCaseText(review.pointTitleMaxChars),
    detail: worstCaseText(review.pointDetailMaxChars),
  };
  const bullet = {
    original: worstCaseText(review.bulletTextMaxChars),
    improved: worstCaseText(review.bulletTextMaxChars),
    reason: worstCaseText(review.bulletReasonMaxChars),
  };
  return {
    cvText: worstCaseText(LIMITS.cvTextMaxChars),
    review: {
      verdict: worstCaseText(review.verdictMaxChars),
      strengths: Array.from({ length: review.pointsCount }, () => point),
      fixes: Array.from({ length: review.pointsCount }, () => point),
      rewrittenBullets: Array.from({ length: review.bulletsMaxCount }, () => bullet),
      suggestedQuestions: Array.from({ length: review.suggestedQuestionsMaxCount }, () =>
        worstCaseText(review.suggestedQuestionMaxChars),
      ),
    },
    history: Array.from({ length: LIMITS.historyMaxMessages }, (_, index) => ({
      role: index % 2 === 0 ? 'user' : 'assistant',
      content: worstCaseText(LIMITS.historyMessageMaxChars),
    })),
    question: worstCaseText(LIMITS.questionMaxChars),
  };
}

describe('JSON body size limit', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ChatSizeTestController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is above the Express default of 100 kB', () => {
    expect(JSON_BODY_LIMIT_BYTES).toBeGreaterThan(100 * 1024);
  });

  it('accepts a chat request with every field at its maximum size', async () => {
    const body = JSON.stringify(buildLargestChatRequest());
    expect(Buffer.byteLength(body)).toBeLessThanOrEqual(JSON_BODY_LIMIT_BYTES);

    const response = await request(app.getHttpServer())
      .post('/api/test/chat-size')
      .set('Content-Type', 'application/json')
      .send(body);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      historyMessages: LIMITS.historyMaxMessages,
      cvTextChars: LIMITS.cvTextMaxChars,
    });
  });

  it('rejects a body over the limit as invalid input', async () => {
    const body = JSON.stringify({ cvText: 'x'.repeat(JSON_BODY_LIMIT_BYTES) });

    const response = await request(app.getHttpServer())
      .post('/api/test/chat-size')
      .set('Content-Type', 'application/json')
      .send(body);

    expect(response.status).toBe(400);
    expect(errorResponseSchema.parse(response.body).error.type).toBe('invalid_input');
  });
});
