import { describe, expect, it, vi } from 'vitest';

import { readPdfText } from './pdf-text.js';

// A PDF that never finishes opening, like a crafted file that keeps PDF.js busy.
vi.mock('unpdf', () => ({
  getDocumentProxy: () => new Promise(() => undefined),
  extractText: () => Promise.reject(new Error('not reached')),
}));

describe('readPdfText timeout', () => {
  it('gives up with kind timeout', async () => {
    const error = await readPdfText(new Uint8Array([1]), { maxPages: 1, timeoutMs: 10 }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({ kind: 'timeout' });
  });
});
