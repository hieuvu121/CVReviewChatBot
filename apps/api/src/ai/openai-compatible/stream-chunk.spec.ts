import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { isCutOff } from './provider-usage.js';
import { readSseData } from './sse-reader.js';
import { parseStreamChunk, type StreamChunk } from './stream-chunk.js';

const source = 'test:model';

function readFixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

/** Every data payload of a captured stream, run through the real reader and parser. */
async function parseCapturedStream(name: string): Promise<StreamChunk[]> {
  const body = new Response(readFixture(name)).body;
  if (!body) {
    throw new Error('fixture has no body');
  }
  const chunks: StreamChunk[] = [];
  for await (const data of readSseData(body)) {
    chunks.push(parseStreamChunk(data, source));
  }
  return chunks;
}

/** The data line of a captured stream that contains the given text. */
function capturedLine(name: string, contains: string): string {
  const line = readFixture(name)
    .split('\n')
    .find((candidate) => candidate.startsWith('data: {') && candidate.includes(contains));
  if (!line) {
    throw new Error(`no line with ${contains} in ${name}`);
  }
  return line.slice('data: '.length);
}

describe('parseStreamChunk', () => {
  it('reads the text of a content chunk', () => {
    const data = '{"choices":[{"delta":{"content":"Hi"},"finish_reason":null}]}';

    expect(parseStreamChunk(data, source)).toEqual({
      text: 'Hi',
      finishReason: undefined,
      usage: undefined,
    });
  });

  it('accepts the real Groq usage chunk with choices: []', () => {
    const data = capturedLine('groq-stream-reasoning.sse.txt', '"choices":[]');

    expect(parseStreamChunk(data, source)).toEqual({
      text: '',
      finishReason: undefined,
      usage: { inputTokens: 77, outputTokens: 54, totalTokens: 131 },
    });
  });

  it('never returns reasoning text (real Groq reasoning chunk)', () => {
    const data = capturedLine('groq-stream-reasoning.sse.txt', '"reasoning"');

    expect(parseStreamChunk(data, source).text).toBe('');
  });

  it('reads the real Gemini last chunk: stop, no content, running usage', () => {
    const data = capturedLine('gemini-stream.sse.txt', '"finish_reason":"stop"');

    expect(parseStreamChunk(data, source)).toEqual({
      text: '',
      finishReason: 'stop',
      usage: { inputTokens: 7, outputTokens: 6, totalTokens: 13 },
    });
  });

  it('passes the finish reason on, so a cut-off reply can be marked', () => {
    const data = '{"choices":[{"delta":{},"finish_reason":"content_filter"}]}';

    expect(isCutOff(parseStreamChunk(data, source).finishReason)).toBe(true);
    expect(isCutOff('length')).toBe(true);
    expect(isCutOff('stop')).toBe(false);
  });

  it('turns an error inside the stream into a retryable ProviderError', () => {
    const data = '{"error":{"message":"upstream failed","code":502}}';

    expect(() => parseStreamChunk(data, source)).toThrow(
      expect.objectContaining({ name: 'ProviderError', retryable: true }),
    );
  });

  it.each([
    ['not JSON', 'Hello there'],
    ['no choices', '{"object":"chat.completion.chunk"}'],
    ['content is not text', '{"choices":[{"delta":{"content":42}}]}'],
  ])('rejects a chunk that is %s as non-retryable, without its text', (_name, data) => {
    let error: unknown;
    try {
      parseStreamChunk(data, source);
    } catch (caught) {
      error = caught;
    }

    expect(error).toMatchObject({ name: 'ProviderError', retryable: false });
    expect((error as Error).message).not.toContain('Hello');
  });
});

describe('captured streams, end to end', () => {
  it('Gemini: text from every chunk, usage from the last one', async () => {
    const chunks = await parseCapturedStream('gemini-stream.sse.txt');

    expect(chunks.map((chunk) => chunk.text).join('')).toBe('Hello, friend! Hi.');
    expect(chunks.at(-1)?.usage).toEqual({ inputTokens: 7, outputTokens: 6, totalTokens: 13 });
  });

  it('Groq: reasoning chunks come first and are never part of the text', async () => {
    const chunks = await parseCapturedStream('groq-stream-reasoning.sse.txt');
    const firstContent = chunks.findIndex((chunk) => chunk.text !== '');
    const text = chunks.map((chunk) => chunk.text).join('');

    expect(firstContent).toBeGreaterThan(10);
    expect(text).not.toMatch(/Need to/);
    expect(text.trim().length).toBeGreaterThan(0);
    expect(chunks.at(-1)?.usage).toEqual({ inputTokens: 77, outputTokens: 54, totalTokens: 131 });
  });
});
