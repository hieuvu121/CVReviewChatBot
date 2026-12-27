import { extractText, getDocumentProxy } from 'unpdf';

import { CV_LIMITS } from './cv-limits.js';

export interface PdfText {
  pageCount: number;
  pagesRead: number;
  text: string;
}

/** PDF.js could not open the file: password-protected, damaged, or too slow to parse. */
export class PdfUnreadableError extends Error {
  constructor(
    readonly kind: 'password' | 'damaged' | 'timeout',
    options?: { cause?: unknown },
  ) {
    super(`PDF unreadable: ${kind}`, options);
    this.name = 'PdfUnreadableError';
  }
}

/** PDF.js logging level for errors only: its warnings are noise in the server logs. */
const PDFJS_ERRORS_ONLY = 0;

/** Reads the text of the first pages with `unpdf` (DECISIONS.md → PDF text extraction). */
export async function readPdfText(
  bytes: Uint8Array,
  limits: { maxPages: number; timeoutMs: number } = {
    maxPages: CV_LIMITS.maxPagesRead,
    timeoutMs: CV_LIMITS.extractTimeoutMs,
  },
): Promise<PdfText> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new PdfUnreadableError('timeout')), limits.timeoutMs);
  });
  // PDF.js takes ownership of the bytes it is given, so it gets a copy.
  const opening = getDocumentProxy(new Uint8Array(bytes), { verbosity: PDFJS_ERRORS_ONLY });
  try {
    const pdf = await Promise.race([opening, timeout]);
    const pagesRead = Math.min(pdf.numPages, limits.maxPages);
    const pages = Array.from({ length: pagesRead }, (_, index) => index + 1);
    const { text } = await Promise.race([extractText(pdf, { mergePages: true, pages }), timeout]);
    return { pageCount: pdf.numPages, pagesRead, text };
  } catch (error) {
    throw toUnreadable(error);
  } finally {
    clearTimeout(timer);
    // Closed once open, also when the timeout fired first.
    void opening.then((pdf) => pdf.loadingTask.destroy()).catch(() => undefined);
  }
}

function toUnreadable(error: unknown): PdfUnreadableError {
  if (error instanceof PdfUnreadableError) return error;
  const kind =
    error instanceof Error && error.name === 'PasswordException' ? 'password' : 'damaged';
  return new PdfUnreadableError(kind, { cause: error });
}
