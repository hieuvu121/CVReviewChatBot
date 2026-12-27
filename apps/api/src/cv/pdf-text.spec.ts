import { describe, expect, it } from 'vitest';

import { buildPdf } from '../../test/support/build-pdf.js';
import { PdfUnreadableError, readPdfText } from './pdf-text.js';

describe('readPdfText', () => {
  it('reads the text and page count of every page', async () => {
    const result = await readPdfText(buildPdf([['Alex Example', 'Developer'], ['Page two']]));

    expect(result).toEqual({
      pageCount: 2,
      pagesRead: 2,
      text: expect.stringContaining('Alex Example\nDeveloper') as unknown,
    });
    expect(result.text).toContain('Page two');
  });

  it('reads only the first pages of a long PDF', async () => {
    const pages = Array.from({ length: 4 }, (_, index) => [`Page ${index + 1}`]);

    const result = await readPdfText(buildPdf(pages), { maxPages: 2, timeoutMs: 10_000 });

    expect(result).toMatchObject({ pageCount: 4, pagesRead: 2 });
    expect(result.text).not.toContain('Page 3');
  });

  it('returns empty text for pages without a text layer', async () => {
    const result = await readPdfText(buildPdf([[], []]));

    expect(result.text.trim()).toBe('');
  });

  it.each([
    ['password', buildPdf([['secret']], { encrypted: true })],
    ['damaged', Buffer.from('%PDF-1.4\nnot really a pdf\n')],
  ])('throws PdfUnreadableError(%s)', async (kind, bytes) => {
    const error = await readPdfText(bytes).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PdfUnreadableError);
    expect(error).toMatchObject({ kind });
  });

  it('leaves the caller bytes untouched', async () => {
    const bytes = buildPdf([['Alex']]);
    const copy = Buffer.from(bytes);

    await readPdfText(bytes);

    expect(bytes.equals(copy)).toBe(true);
  });
});
