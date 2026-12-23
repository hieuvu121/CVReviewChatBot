import { errorResponseSchema, reviewRequestSchema, type ReviewRequest } from '@cv-review/shared';
import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { AppError } from '../src/common/errors/app-error.js';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe.js';

/** Routes that exist only in this test, to trigger each kind of error. */
@Controller('test')
class ErrorTestController {
  @Post('echo')
  echo(@Body(new ZodValidationPipe(reviewRequestSchema)) body: ReviewRequest) {
    return body;
  }

  @Get('ai-unavailable')
  aiUnavailable() {
    throw new AppError('ai_unavailable', 'The free AI quota is used up for today.', {
      retryAfter: 3600,
      reason: 'quota_exhausted',
    });
  }

  @Get('crash')
  crash() {
    throw new Error('database password=hunter2');
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('error handling and request ids', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ErrorTestController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('X-Request-Id', () => {
    it('is generated when the client sends none', async () => {
      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.headers['x-request-id']).toMatch(UUID);
    });

    it('reuses a valid incoming id', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .set('X-Request-Id', 'abc-123');

      expect(response.headers['x-request-id']).toBe('abc-123');
    });

    it('replaces an id that is unsafe to log', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .set('X-Request-Id', 'bad id\twith spaces');

      expect(response.headers['x-request-id']).toMatch(UUID);
    });

    it('is also set on error responses', async () => {
      const response = await request(app.getHttpServer()).get('/api/test/crash');

      expect(response.headers['x-request-id']).toMatch(UUID);
    });
  });

  describe('error responses', () => {
    it('returns the shared format for an unknown route', async () => {
      const response = await request(app.getHttpServer()).get('/api/does-not-exist');

      expect(response.status).toBe(404);
      expect(errorResponseSchema.parse(response.body).error).toMatchObject({
        type: 'invalid_input',
        retryable: false,
      });
    });

    it('returns invalid_input for malformed JSON', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/test/echo')
        .set('Content-Type', 'application/json')
        .send('{"cvText": ');

      expect(response.status).toBe(400);
      expect(errorResponseSchema.parse(response.body).error.type).toBe('invalid_input');
    });

    it('returns invalid_input when the body fails the shared schema', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/test/echo')
        .send({ cvText: '   ' });

      expect(response.status).toBe(400);
      expect(errorResponseSchema.parse(response.body).error.type).toBe('invalid_input');
    });

    it('passes a valid body through, parsed by the schema', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/test/echo')
        .send({ cvText: '  Jane Doe  ' });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ cvText: 'Jane Doe' });
    });

    it('returns an AppError with retryAfter, reason and a Retry-After header', async () => {
      const response = await request(app.getHttpServer()).get('/api/test/ai-unavailable');

      expect(response.status).toBe(503);
      expect(response.headers['retry-after']).toBe('3600');
      expect(response.body).toEqual({
        error: {
          type: 'ai_unavailable',
          message: 'The free AI quota is used up for today.',
          retryable: true,
          retryAfter: 3600,
          reason: 'quota_exhausted',
        },
      });
    });

    it('hides the details of an unexpected error', async () => {
      const response = await request(app.getHttpServer()).get('/api/test/crash');

      expect(response.status).toBe(500);
      expect(errorResponseSchema.parse(response.body).error).toMatchObject({
        type: 'internal',
        retryable: true,
      });
      expect(response.text).not.toContain('hunter2');
      expect(response.text).not.toContain('at ');
    });
  });
});
