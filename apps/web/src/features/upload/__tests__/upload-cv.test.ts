import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiRequestError } from '../../../api/api-error';
import { FakeXhr } from '../../../test/fake-xhr';
import { SAMPLE_CV } from '../../../test/sample-cv';
import { uploadCv, type UploadProgress } from '../upload-cv';

const file = new File(['%PDF-'], 'alex-cv.pdf', { type: 'application/pdf' });

describe('uploadCv', () => {
  beforeEach(() => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the file and reports upload progress, then reading', async () => {
    const steps: UploadProgress[] = [];
    const result = uploadCv(file, (progress) => steps.push(progress));
    const xhr = FakeXhr.last!;

    xhr.progress(50, 200);
    xhr.respond(200, SAMPLE_CV);

    await expect(result).resolves.toEqual(SAMPLE_CV);
    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('/api/cv/extract');
    expect((xhr.sentBody as FormData).get('file')).toBe(file);
    expect(steps).toEqual([
      { stage: 'uploading', percent: 0 },
      { stage: 'uploading', percent: 25 },
      { stage: 'reading' },
    ]);
  });

  it('rejects with the API error', async () => {
    const result = uploadCv(file, () => undefined);

    FakeXhr.last!.respond(422, {
      error: { type: 'cv_too_short', message: 'Too short.', retryable: false },
    });

    const error = await result.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).apiError.type).toBe('cv_too_short');
  });

  it('rejects a success response that does not match the schema', async () => {
    const result = uploadCv(file, () => undefined);

    FakeXhr.last!.respond(200, { fileName: 'x' });

    await expect(result).rejects.toMatchObject({ apiError: { type: 'internal' } });
  });

  it('rejects with a retryable error when the network fails', async () => {
    const result = uploadCv(file, () => undefined);

    FakeXhr.last!.failNetwork();

    await expect(result).rejects.toMatchObject({ apiError: { retryable: true } });
  });

  it('aborts the request when the signal aborts', async () => {
    const controller = new AbortController();
    const result = uploadCv(file, () => undefined, controller.signal);

    controller.abort();

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeXhr.last!.aborted).toBe(true);
  });
});
