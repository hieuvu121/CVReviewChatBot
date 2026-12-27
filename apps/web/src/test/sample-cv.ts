import type { CvExtractResponse } from '@cv-review/shared';

export const SAMPLE_CV: CvExtractResponse = {
  fileName: 'alex-cv.pdf',
  sizeBytes: 245_760,
  pageCount: 2,
  cvText: 'Alex Example. Built APIs for the sales system.',
  charCount: 46,
  truncated: false,
  likelyNonEnglish: false,
};
