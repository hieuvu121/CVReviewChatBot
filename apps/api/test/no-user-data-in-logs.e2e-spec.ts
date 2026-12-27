import type { LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AI_PROVIDER } from '../src/ai/ai-provider.js';
import { FakeProvider } from '../src/ai/testing/fake-provider.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { buildPdf } from './support/build-pdf.js';
import { buildReviewReply } from './support/review-reply.js';
import { SAMPLE_CV_LINES } from './support/sample-cv.js';
import { parseChatEvents } from './support/sse-events.js';

/** Words that appear only in the user's data, so finding one in a log is a leak. */
const CV_MARKER = 'Zanzibar Quokka Holdings';
const FILE_NAME = 'alex-private-cv.pdf';
const QUESTION = 'Should I mention my Quokka sabbatical?';
const REPLY = 'Yes, describe the Quokka sabbatical in one line.';

/** Keeps every line the app logs, at every level. */
class CollectingLogger implements LoggerService {
  readonly lines: string[] = [];
  log = (...parts: unknown[]) => this.keep(parts);
  error = (...parts: unknown[]) => this.keep(parts);
  warn = (...parts: unknown[]) => this.keep(parts);
  debug = (...parts: unknown[]) => this.keep(parts);
  verbose = (...parts: unknown[]) => this.keep(parts);
  private keep(parts: unknown[]) {
    this.lines.push(
      parts.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '),
    );
  }
}

describe('F6: user data never reaches the logs', () => {
  let app: NestExpressApplication | undefined;

  afterEach(async () => {
    await app?.close();
    vi.restoreAllMocks();
  });

  it('logs no CV text, file name, question or reply during upload → review → chat', async () => {
    const consoleLines: string[] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...parts: unknown[]) => {
        consoleLines.push(parts.map(String).join(' '));
      });
    }
    const logger = new CollectingLogger();
    const fake = new FakeProvider([
      { kind: 'reply', tokens: [JSON.stringify(buildReviewReply())] },
      { kind: 'reply', tokens: [REPLY] },
    ]);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AI_PROVIDER)
      .useValue(fake)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger });
    configureApp(app);
    await app.init();
    const server = app.getHttpServer();

    const pdf = buildPdf([[...SAMPLE_CV_LINES, `Volunteer, ${CV_MARKER} (2020)`]]);
    const extracted = await request(server).post('/api/cv/extract').attach('file', pdf, FILE_NAME);
    const { cvText } = extracted.body as { cvText: string };
    expect(cvText).toContain(CV_MARKER);
    const reviewed = await request(server).post('/api/review').send({ cvText });
    const chatted = await request(server)
      .post('/api/chat')
      .send({
        cvText,
        review: (reviewed.body as { review: unknown }).review,
        history: [],
        question: QUESTION,
      })
      .buffer(true);
    // Errors are logged too: an invalid request must not leak its body either.
    await request(server).post('/api/chat').send({ cvText, question: QUESTION });

    const reply = parseChatEvents(chatted.text)
      .map((event) => (event.event === 'token' ? event.data.text : ''))
      .join('');
    expect(reply).toBe(REPLY);
    const everything = [...logger.lines, ...consoleLines].join('\n');
    expect(logger.lines.length).toBeGreaterThan(3);
    for (const secret of [CV_MARKER, 'Quokka', FILE_NAME, 'alex-private', 'Alex Example']) {
      expect(everything).not.toContain(secret);
    }
  });
});
