import { LIMITS } from '@cv-review/shared';
import { describe, expect, it } from 'vitest';

import { buildPdf } from '../../test/support/build-pdf.js';
import { SAMPLE_CV_LINES } from '../../test/support/sample-cv.js';
import { CvExtractService } from './cv-extract.service.js';

const service = new CvExtractService();

function extract(bytes: Uint8Array, fileName = 'alex-cv.pdf') {
  return service.extract({ fileName, bytes });
}

async function errorType(bytes: Uint8Array): Promise<unknown> {
  const error = await extract(bytes).catch((caught: unknown) => caught);
  return (error as { type?: unknown }).type;
}

describe('CvExtractService', () => {
  it('returns the CV text and its details', async () => {
    const bytes = buildPdf([SAMPLE_CV_LINES]);

    const result = await extract(bytes);

    expect(result).toMatchObject({
      fileName: 'alex-cv.pdf',
      sizeBytes: bytes.length,
      pageCount: 1,
      truncated: false,
      likelyNonEnglish: false,
    });
    expect(result.cvText).toContain('Built APIs for the sales system');
    expect(result.charCount).toBe(result.cvText.length);
  });

  it('warns about a CV in French written without accents (errors.md 1.3)', async () => {
    const french = [
      'Alex Exemple - Developpeur web',
      'Experience',
      'Developpeur pour une equipe de cinq personnes dans une petite entreprise',
      'Responsable des API pour le systeme de vente et du tableau de bord pour les agents',
      'Mise en place des tests avec la base de donnees et le service de facturation',
      'Formation',
      "Licence en informatique a l'universite de Lyon, avec mention",
      'Competences: React, NestJS, PostgreSQL, Docker, TypeScript, Git, et methodes agiles',
    ];

    expect((await extract(buildPdf([french]))).likelyNonEnglish).toBe(true);
  });

  it('cuts text over the maximum and marks it truncated', async () => {
    const longPage = Array.from({ length: 50 }, (_, index) => `${index} ${'word '.repeat(12)}`);
    const pages = Array.from({ length: 6 }, () => longPage);

    const result = await extract(buildPdf(pages));

    expect(result.cvText.length).toBeLessThanOrEqual(LIMITS.cvTextMaxChars);
    expect(result.charCount).toBeGreaterThan(LIMITS.cvTextMaxChars);
    expect(result.truncated).toBe(true);
  });

  it('marks a CV with more pages than are read as truncated', async () => {
    const pages = Array.from({ length: 12 }, () => SAMPLE_CV_LINES);

    const result = await extract(buildPdf(pages));

    expect(result).toMatchObject({ pageCount: 12, truncated: true });
  });

  it('reads a 2-page CV whose second page is nearly empty', async () => {
    const result = await extract(buildPdf([SAMPLE_CV_LINES, ['References on request']]));

    expect(result.pageCount).toBe(2);
    expect(result.cvText).toContain('References on request');
  });

  it('accepts a PDF header that starts after a few other bytes', async () => {
    const bytes = Buffer.concat([Buffer.alloc(100, 0x20), buildPdf([SAMPLE_CV_LINES])]);

    expect((await extract(bytes)).pageCount).toBe(1);
  });

  it('rejects a file whose PDF header comes after the first 1024 bytes', async () => {
    const bytes = Buffer.concat([Buffer.alloc(1024, 0x20), buildPdf([SAMPLE_CV_LINES])]);

    expect(await errorType(bytes)).toBe('unsupported_file');
  });

  it.each([
    ['unsupported_file', Buffer.from('Hello, this is a text file')],
    ['pdf_unreadable', buildPdf([SAMPLE_CV_LINES], { encrypted: true })],
    ['pdf_unreadable', Buffer.from('%PDF-1.7\ngarbage')],
    ['pdf_no_text', buildPdf([[], []])],
    ['cv_too_short', buildPdf([['Alex Example', 'Developer']])],
  ])('rejects with %s', async (type, bytes) => {
    expect(await errorType(bytes)).toBe(type);
  });
});
