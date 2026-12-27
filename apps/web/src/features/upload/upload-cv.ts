import { type CvExtractResponse, cvExtractResponseSchema } from '@cv-review/shared';

import {
  ApiRequestError,
  UNEXPECTED_ERROR,
  NETWORK_ERROR,
  apiErrorFromResponse,
} from '../../api/api-error';

export type UploadProgress = { stage: 'uploading'; percent: number } | { stage: 'reading' };

/**
 * `POST /api/cv/extract`. Uses XMLHttpRequest, not fetch, because only XHR reports upload
 * progress. Rejects with ApiRequestError, or an AbortError when `signal` aborts.
 */
export function uploadCv(
  file: File,
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<CvExtractResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/cv/extract');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress({ stage: 'uploading', percent: Math.round((event.loaded / event.total) * 100) });
      }
    };
    // The file is on the server; it is now reading the PDF.
    xhr.upload.onload = () => onProgress({ stage: 'reading' });

    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiRequestError(apiErrorFromResponse(xhr.status, xhr.responseText)));
        return;
      }
      try {
        resolve(cvExtractResponseSchema.parse(JSON.parse(xhr.responseText)));
      } catch {
        reject(new ApiRequestError(UNEXPECTED_ERROR));
      }
    };
    xhr.onerror = () => reject(new ApiRequestError(NETWORK_ERROR));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });

    const form = new FormData();
    form.append('file', file);
    onProgress({ stage: 'uploading', percent: 0 });
    xhr.send(form);
  });
}
