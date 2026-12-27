import { cvExtractResponseSchema, errorResponseSchema, LIMITS } from '@cv-review/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { buildPdf } from './support/build-pdf.js';
import { SAMPLE_CV_LINES } from './support/sample-cv.js';

describe('POST /api/cv/extract', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const upload = (bytes: Buffer, fileName = 'alex-cv.pdf', field = 'file') =>
    request(app.getHttpServer()).post('/api/cv/extract').attach(field, bytes, fileName);

  function errorOf(response: request.Response) {
    return errorResponseSchema.parse(response.body).error;
  }

  it('returns the extracted CV text', async () => {
    const response = await upload(buildPdf([SAMPLE_CV_LINES]));

    expect(response.status).toBe(200);
    const body = cvExtractResponseSchema.parse(response.body);
    expect(body).toMatchObject({ fileName: 'alex-cv.pdf', pageCount: 1, truncated: false });
    expect(body.cvText).toContain('Built APIs for the sales system');
  });

  it.each([
    ['unsupported_file', 415, Buffer.from('just some text')],
    ['pdf_unreadable', 422, buildPdf([SAMPLE_CV_LINES], { encrypted: true })],
    ['pdf_no_text', 422, buildPdf([[]])],
    ['cv_too_short', 422, buildPdf([['Alex Example - Full-stack Developer']])],
  ])('answers %s with HTTP %i', async (type, status, bytes) => {
    const response = await upload(bytes);

    expect(response.status).toBe(status);
    expect(errorOf(response)).toMatchObject({ type, retryable: false });
  });

  it('rejects a file over the size limit with file_too_large', async () => {
    const bytes = Buffer.concat([buildPdf([SAMPLE_CV_LINES]), Buffer.alloc(LIMITS.cvFileMaxBytes)]);

    const response = await upload(bytes);

    expect(response.status).toBe(413);
    expect(errorOf(response).type).toBe('file_too_large');
  });

  it('rejects a request without a file', async () => {
    const response = await request(app.getHttpServer()).post('/api/cv/extract').field('note', 'x');

    expect(response.status).toBe(400);
    expect(errorOf(response).type).toBe('invalid_input');
  });

  it('rejects a file sent under another field name', async () => {
    const response = await upload(buildPdf([SAMPLE_CV_LINES]), 'cv.pdf', 'document');

    expect(response.status).toBe(400);
    expect(errorOf(response).type).toBe('invalid_input');
  });
});
