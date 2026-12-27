/** Server-side limits for reading a CV (docs/design/features/F1-upload.md → 1). */
export const CV_LIMITS = {
  /** A CV is 1–3 pages; parsing more only costs time on the event loop. */
  maxPagesRead: 10,
  extractTimeoutMs: 10_000,
  /** Less text than this is not a CV worth reviewing. */
  minChars: 300,
  /** Fewer non-space characters per page read means a scanned PDF. */
  minCharsPerPage: 20,
  fileNameMaxChars: 200,
} as const;
