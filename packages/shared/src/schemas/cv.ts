import * as z from 'zod';

import { LIMITS } from './limits.js';

/** Response of `POST /api/cv/extract` (docs/design/API.md). */
export const cvExtractResponseSchema = z.object({
  fileName: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  pageCount: z.number().int().positive(),
  /** Already cut to the maximum length when `truncated` is true. */
  cvText: z.string().min(1).max(LIMITS.cvTextMaxChars),
  /** Length of the extracted text before any cut. */
  charCount: z.number().int().positive(),
  truncated: z.boolean(),
  /** A simple heuristic: the UI warns but continues (the app is English-only). */
  likelyNonEnglish: z.boolean(),
});

export type CvExtractResponse = z.infer<typeof cvExtractResponseSchema>;
