/** One server-sent event: its name and its data lines joined with "\n". */
export interface SseMessage {
  event: string;
  data: string;
}

/**
 * Splits a text stream into server-sent events (the parts of the SSE format the chat uses).
 * Network chunks can end anywhere, even inside a field, so the unfinished part is kept until
 * the next chunk. Accepts `\n`, `\r\n` and `\r` line ends, several `data:` lines, and ignores
 * comment lines (`:`) and unknown fields. An event without a blank line after it never ends.
 */
export class SseParser {
  private buffer = '';
  private event = '';
  private data: string[] = [];
  /** The last chunk ended with "\r": a "\n" starting the next one belongs to that line end. */
  private endedWithCarriageReturn = false;

  push(chunk: string): SseMessage[] {
    const text = this.endedWithCarriageReturn && chunk.startsWith('\n') ? chunk.slice(1) : chunk;
    this.endedWithCarriageReturn = text.endsWith('\r');
    this.buffer += text;
    const messages: SseMessage[] = [];
    const lines = this.buffer.split(/\r\n|\r|\n/);
    // The last piece has no line end yet.
    this.buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line === '') {
        if (this.data.length > 0) {
          messages.push({ event: this.event || 'message', data: this.data.join('\n') });
        }
        this.event = '';
        this.data = [];
        continue;
      }
      if (line.startsWith(':')) continue;
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? '' : line.slice(colon + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') this.event = value;
      if (field === 'data') this.data.push(value);
    }
    return messages;
  }
}
