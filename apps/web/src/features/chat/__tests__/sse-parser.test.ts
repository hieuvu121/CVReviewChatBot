import { describe, expect, it } from 'vitest';

import { SseParser } from '../sse-parser';

/** Feeds the chunks in order and returns every event they complete. */
const parse = (...chunks: string[]) => {
  const parser = new SseParser();
  return chunks.flatMap((chunk) => parser.push(chunk));
};

describe('SseParser', () => {
  it('reads named events separated by blank lines', () => {
    expect(parse('event: token\ndata: {"text":"Hi"}\n\nevent: done\ndata: {}\n\n')).toEqual([
      { event: 'token', data: '{"text":"Hi"}' },
      { event: 'done', data: '{}' },
    ]);
  });

  it('keeps an event that is split across chunks, even inside a field', () => {
    expect(parse('eve', 'nt: tok', 'en\ndata: {"te', 'xt":"Hi"}\n', '\n')).toEqual([
      { event: 'token', data: '{"text":"Hi"}' },
    ]);
  });

  it('accepts \\r\\n and \\r line ends, also when \\r\\n is split between chunks', () => {
    expect(parse('event: a\r\ndata: 1\r\n\r\n', 'event: b\rdata: 2\r\r')).toEqual([
      { event: 'a', data: '1' },
      { event: 'b', data: '2' },
    ]);
    expect(parse('event: a\r', '\ndata: 1\r', '\n\r', '\n')).toEqual([{ event: 'a', data: '1' }]);
  });

  it('joins several data lines with a newline', () => {
    expect(parse('data: first\ndata: second\n\n')).toEqual([
      { event: 'message', data: 'first\nsecond' },
    ]);
  });

  it('ignores comments, unknown fields and blank lines without data', () => {
    expect(parse(': keep-alive\n\nid: 7\nretry: 100\nevent: done\ndata:{}\n\n')).toEqual([
      { event: 'done', data: '{}' },
    ]);
  });

  it('does not emit an event until its blank line arrives', () => {
    expect(parse('event: token\ndata: {"text":"Hi"}\n')).toEqual([]);
  });
});
