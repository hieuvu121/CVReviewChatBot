import { describe, expect, it } from 'vitest';

import { ProviderError } from '../ai-errors.js';
import { parseCompletion } from './completion-response.js';

const source = 'groq:openai/gpt-oss-20b';

function completion(choice: object, extra: object = {}): object {
  return { id: 'x', choices: [choice], ...extra };
}

describe('parseCompletion', () => {
  it('returns the content string as sent, with usage', () => {
    const body = completion(
      { message: { role: 'assistant', content: '{"verdict":"Good"}' }, finish_reason: 'stop' },
      { usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } },
    );

    expect(parseCompletion(body, source)).toEqual({
      text: '{"verdict":"Good"}',
      usage: { inputTokens: 120, outputTokens: 30, totalTokens: 150 },
    });
  });

  it('returns null usage when the provider sends none', () => {
    const body = completion({ message: { content: 'Hi' }, finish_reason: 'stop' });

    expect(parseCompletion(body, source).usage).toBe(null);
  });

  it.each([
    ['no choices', { choices: [] }],
    ['not an object', 'oops'],
    ['a choice without a message', { choices: [{ finish_reason: 'stop' }] }],
  ])('rejects an unexpected format (%s) as non-retryable', (_name, body) => {
    expect(() => parseCompletion(body, source)).toThrow(
      expect.objectContaining({ name: 'ProviderError', retryable: false }),
    );
  });

  it.each([
    ['null content', null],
    ['blank content', '   '],
  ])('rejects an empty reply (%s)', (_name, content) => {
    const body = completion({ message: { content }, finish_reason: 'stop' });

    expect(() => parseCompletion(body, source)).toThrow(/empty reply/);
  });

  it('rejects a reply cut off at max_tokens, even with some text', () => {
    const body = completion({ message: { content: '{"verdict":"Go' }, finish_reason: 'length' });

    expect(() => parseCompletion(body, source)).toThrow(ProviderError);
    expect(() => parseCompletion(body, source)).toThrow(/cut off at max_tokens/);
  });

  it('rejects a reply stopped by a content filter like a cut-off one', () => {
    const body = completion({ message: { content: 'Part' }, finish_reason: 'content_filter' });

    expect(() => parseCompletion(body, source)).toThrow(
      expect.objectContaining({ name: 'ProviderError', retryable: false }),
    );
  });
});
