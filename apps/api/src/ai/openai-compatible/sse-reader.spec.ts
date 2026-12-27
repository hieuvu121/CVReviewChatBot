import { describe, expect, it } from 'vitest';

import { readSseData } from './sse-reader.js';

const encoder = new TextEncoder();

/** A body that arrives in the given network pieces. */
function bodyOf(...pieces: (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const piece of pieces) {
        controller.enqueue(typeof piece === 'string' ? encoder.encode(piece) : piece);
      }
      controller.close();
    },
  });
}

async function collect(body: ReadableStream<Uint8Array>): Promise<string[]> {
  const payloads: string[] = [];
  for await (const data of readSseData(body)) {
    payloads.push(data);
  }
  return payloads;
}

describe('readSseData', () => {
  it('yields each data payload', async () => {
    expect(await collect(bodyOf('data: {"a":1}\n\ndata: {"b":2}\n\n'))).toEqual([
      '{"a":1}',
      '{"b":2}',
    ]);
  });

  it('joins a line cut across two network chunks', async () => {
    expect(await collect(bodyOf('data: {"te', 'xt":"hi"}\n\n'))).toEqual(['{"text":"hi"}']);
  });

  it('accepts CRLF line endings', async () => {
    expect(await collect(bodyOf('data: one\r\n\r\ndata: two\r\n\r\n'))).toEqual(['one', 'two']);
  });

  it('ignores every line that is not data: (event, id, comments, blanks)', async () => {
    const body = bodyOf(': OPENROUTER PROCESSING\n\nevent: message\nid: 7\ndata: kept\n\n\n');

    expect(await collect(body)).toEqual(['kept']);
  });

  it('stops at [DONE] and ignores anything after it', async () => {
    expect(await collect(bodyOf('data: one\n\ndata: [DONE]\n\ndata: late\n\n'))).toEqual(['one']);
  });

  it('reads a last line that has no newline', async () => {
    expect(await collect(bodyOf('data: one\n\ndata: last'))).toEqual(['one', 'last']);
  });

  it('keeps a multi-byte character split across two network chunks', async () => {
    const bytes = encoder.encode('data: café\n\n');
    const splitAt = bytes.indexOf(0xc3) + 1; // inside the two bytes of "é"

    expect(await collect(bodyOf(bytes.slice(0, splitAt), bytes.slice(splitAt)))).toEqual(['café']);
  });

  it('cancels the body when the reader stops early', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: one\n\ndata: two\n\n'));
      },
      cancel() {
        cancelled = true;
      },
    });

    for await (const data of readSseData(body)) {
      expect(data).toBe('one');
      break;
    }

    expect(cancelled).toBe(true);
  });

  it('passes on the error when the body fails', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: one\n\n'));
        controller.error(new Error('connection reset'));
      },
    });

    await expect(collect(body)).rejects.toThrow('connection reset');
  });
});
