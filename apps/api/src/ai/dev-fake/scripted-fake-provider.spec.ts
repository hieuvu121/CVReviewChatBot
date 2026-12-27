import type { ChatRequest, ChatStreamEvent } from '@cv-review/shared';
import { describe, expect, it } from 'vitest';

import { ChatService } from '../../chat/chat.service.js';
import { ReviewService } from '../../review/review.service.js';
import { buildReviewReply } from '../../../test/support/review-reply.js';
import { SAMPLE_CV_LINES } from '../../../test/support/sample-cv.js';
import { scenarioOf } from './fake-scenarios.js';
import { ScriptedFakeProvider } from './scripted-fake-provider.js';

const CV = SAMPLE_CV_LINES.join('\n');
const fake = () => new ScriptedFakeProvider({ startMs: 0, slowTokenMs: 0, tokenMs: 0 });
const context = () => ({ signal: new AbortController().signal, requestId: 'r1' });

async function chat(question: string): Promise<ChatStreamEvent[]> {
  const request: ChatRequest = { cvText: CV, review: buildReviewReply(), history: [], question };
  const events: ChatStreamEvent[] = [];
  for await (const event of new ChatService(fake()).chat(request, context())) events.push(event);
  return events;
}

const text = (events: ChatStreamEvent[]) =>
  events.map((event) => (event.event === 'token' ? event.data.text : '')).join('');

describe('scenarioOf', () => {
  it.each([
    ['#fail-mid What next?', 'fail-mid'],
    ['  #MARKDOWN show me', 'markdown'],
    ['#unknown tag', 'slow'],
    ['No tag at all', 'slow'],
    ['A tag later #canary does not count', 'slow'],
  ])('reads %j as %s', (question, scenario) => {
    expect(scenarioOf(question)).toBe(scenario);
  });
});

describe('ScriptedFakeProvider', () => {
  it('gives a review that passes the real review checks', async () => {
    const response = await new ReviewService(fake()).review(CV, context());

    expect(response.meta.provider).toBe('fake');
    expect(response.review.rewrittenBullets.map((bullet) => bullet.original)).toEqual([
      'Built APIs for the sales system',
      'Maintained the React dashboard used by 40 support agents',
    ]);
  });

  it('streams a Markdown answer by default', async () => {
    const events = await chat('How can I improve my summary?');

    expect(text(events)).toContain('**scripted answer**');
    expect(events.at(-1)?.event).toBe('done');
  });

  it('#fail-before fails before the first token', async () => {
    await expect(chat('#fail-before Hi')).rejects.toMatchObject({ type: 'ai_unavailable' });
  });

  it('#fail-mid sends some text, then an error event', async () => {
    const events = await chat('#fail-mid Hi');

    expect(text(events).length).toBeGreaterThan(0);
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { type: 'ai_unavailable' } });
  });

  it('#truncated ends with done and truncated: true', async () => {
    expect((await chat('#truncated Hi')).at(-1)).toMatchObject({
      event: 'done',
      data: { truncated: true },
    });
  });

  it('#canary leaks the real canary, which the chat service stops', async () => {
    const events = await chat('#canary Hi');

    expect(events.at(-1)).toMatchObject({ event: 'error', data: { type: 'ai_invalid_output' } });
    expect(text(events)).not.toMatch(/CNRY-/);
  });

  it('#markdown holds every case the renderer must handle', async () => {
    const reply = text(await chat('#markdown Hi'));

    for (const part of ['```', '](https://', '](javascript:', '![', '<script>']) {
      expect(reply).toContain(part);
    }
  });
});
