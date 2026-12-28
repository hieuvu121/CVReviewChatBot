import { type CvExtractResponse, LIMITS } from '@cv-review/shared';
import { Injectable } from '@nestjs/common';

import { AppError } from '../common/errors/app-error.js';
import { CV_LIMITS } from './cv-limits.js';
import { looksEnglish } from '../review/english-check.js';
import { cleanCvText, cleanFileName, countVisibleCharacters } from './cv-text.js';
import { PdfUnreadableError, readPdfText } from './pdf-text.js';

/** User-facing messages (docs/design/features/F1-upload.md → 2). */
export const CV_ERROR_MESSAGES = {
  unsupported_file: 'This file is not a PDF. Please upload your CV as a PDF.',
  file_too_large: 'This file is larger than 4 MB. Please upload a smaller PDF.',
  pdf_unreadable:
    'This PDF could not be read. It may be password-protected or damaged. Try exporting it again.',
  pdf_no_text:
    'This PDF has no text we can read. It may be a scanned image. Please upload a PDF exported from a document editor.',
  cv_too_short: 'We found very little text in this PDF. Please check that it is your full CV.',
} as const;

const PDF_SIGNATURE = '%PDF-';
/** PDF readers accept a header a little way into the file (some tools write bytes before it). */
const SIGNATURE_SEARCH_BYTES = 1024;

export interface UploadedCv {
  fileName: string;
  bytes: Uint8Array;
}

/** Turns an uploaded PDF into the CV text the review and chat use. Never logs the content. */
@Injectable()
export class CvExtractService {
  async extract({ fileName, bytes }: UploadedCv): Promise<CvExtractResponse> {
    if (
      !Buffer.from(bytes.subarray(0, SIGNATURE_SEARCH_BYTES)).includes(PDF_SIGNATURE, 0, 'latin1')
    ) {
      throw new AppError('unsupported_file', CV_ERROR_MESSAGES.unsupported_file);
    }

    const pdf = await readPdfText(bytes).catch((error: unknown) => {
      if (error instanceof PdfUnreadableError) {
        throw new AppError('pdf_unreadable', CV_ERROR_MESSAGES.pdf_unreadable, { cause: error });
      }
      throw error;
    });

    const text = cleanCvText(pdf.text);
    // Total over the pages read, so one nearly empty page (a short last page) does not count as a scan.
    if (countVisibleCharacters(text) < CV_LIMITS.minCharsPerPage * pdf.pagesRead) {
      throw new AppError('pdf_no_text', CV_ERROR_MESSAGES.pdf_no_text);
    }
    if (text.length < CV_LIMITS.minChars) {
      throw new AppError('cv_too_short', CV_ERROR_MESSAGES.cv_too_short);
    }

    const cvText = text.slice(0, LIMITS.cvTextMaxChars).trimEnd();
    return {
      fileName: cleanFileName(fileName),
      sizeBytes: bytes.length,
      pageCount: pdf.pageCount,
      cvText,
      charCount: text.length,
      truncated: cvText.length < text.length || pdf.pagesRead < pdf.pageCount,
      // Same check as the review's output: letters outside A–Z, or mostly foreign function words.
      likelyNonEnglish: !looksEnglish(text),
    };
  }
}
