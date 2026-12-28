import type { LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { AI_PROVIDER } from '../src/ai/ai-provider.js';
import { FakeProvider } from '../src/ai/testing/fake-provider.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { SAMPLE_CV_LINES } from './support/sample-cv.js';

/** Keeps the context and message of each line, by level. */
class LevelLogger implements LoggerService {
  readonly lines: { level: string; message: string }[] = [];
  log = (message: unknown) => this.keep('log', message);
  error = (message: unknown) => this.keep('error', message);
  warn = (message: unknown) => this.keep('warn', message);
  private keep(level: string, message: unknown) {
    this.lines.push({ level, message: String(message) });
  }
}

describe('a client that leaves during the review (errors.md 1.6)', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('stops the AI call and logs no 500 error', async () => {
    const fake = new FakeProvider([{ kind: 'hang' }]);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_PROVIDER)
      .useValue(fake)
      .compile();
    const logger = new LevelLogger();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger });
    configureApp(app);
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    const client = new AbortController();

    const pending = fetch(`http://127.0.0.1:${port}/api/review`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cvText: SAMPLE_CV_LINES.join('\n') }),
      signal: client.signal,
    }).catch(() => 'left');
    await expect.poll(() => fake.requests.length).toBe(1);
    client.abort();

    expect(await pending).toBe('left');
    await expect.poll(() => fake.requests[0]!.signal.aborted).toBe(true);
    await expect
      .poll(() =>
        logger.lines.some((line) => line.message.includes('client left before the answer')),
      )
      .toBe(true);
    expect(logger.lines.filter((line) => line.level === 'error')).toEqual([]);
  });
});
