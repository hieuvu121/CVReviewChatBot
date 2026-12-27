import { type ApiError, LIMITS } from '@cv-review/shared';

/** Same words as the server (docs/design/features/F1-upload.md → 2), checked before uploading. */
export const FILE_MESSAGES = {
  notPdf: 'This file is not a PDF. Please upload your CV as a PDF.',
  tooLarge: 'This file is larger than 4 MB. Please upload a smaller PDF.',
  empty: 'This file is empty. Please choose your CV again.',
} as const;

function looksLikePdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

/** A problem the browser can spot without uploading; the server checks again. */
export function checkFile(file: File): ApiError | undefined {
  if (!looksLikePdf(file)) {
    return { type: 'unsupported_file', message: FILE_MESSAGES.notPdf, retryable: false };
  }
  if (file.size > LIMITS.cvFileMaxBytes) {
    return { type: 'file_too_large', message: FILE_MESSAGES.tooLarge, retryable: false };
  }
  if (file.size === 0) {
    return { type: 'unsupported_file', message: FILE_MESSAGES.empty, retryable: false };
  }
  return undefined;
}

/** "245 KB", "1.4 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
