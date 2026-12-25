const DATA_PREFIX = 'data:';
const END_OF_STREAM = '[DONE]';

/**
 * Yields the payload of each `data:` line of a server-sent events body, until `data: [DONE]`
 * or the end of the body. Every other line (`event:`, `id:`, `: comment`, blank) is ignored.
 * If the reader stops early, the body is cancelled so the connection is released.
 */
export async function* readSseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  // `stream: true` keeps a multi-byte character split across two network chunks intact.
  const decoder = new TextDecoder();
  let pending = '';
  let finished = false;

  try {
    while (!finished) {
      const { done, value } = await reader.read();
      pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = pending.split(/\r?\n/);
      // The last piece may be a line cut in half; keep it unless the body has ended.
      pending = done ? '' : (lines.pop() ?? '');

      for (const line of lines) {
        const data = readDataLine(line);
        if (data === END_OF_STREAM) {
          return;
        }
        if (data !== undefined) {
          yield data;
        }
      }
      finished = done;
    }
  } finally {
    // Runs on [DONE], on the end of the body, on an error and when the reader stops early.
    await reader.cancel().catch(() => {
      // The body already failed; the error being thrown from read() is the one that matters.
    });
  }
}

function readDataLine(line: string): string | undefined {
  if (!line.startsWith(DATA_PREFIX)) {
    return undefined;
  }
  return line.slice(DATA_PREFIX.length).trim();
}
