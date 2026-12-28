import type { ApiError, CvExtractResponse } from '@cv-review/shared';
import { useEffect, useRef, useState } from 'react';

import { ApiRequestError, UNEXPECTED_ERROR } from '../../api/api-error';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Dropzone } from './Dropzone';
import { checkFile, formatFileSize } from './file-checks';
import { uploadCv } from './upload-cv';
import './UploadScreen.css';

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; file: File; percent: number }
  | { status: 'reading'; file: File }
  | { status: 'error'; file: File; error: ApiError };

interface UploadScreenProps {
  onUploaded: (cv: CvExtractResponse) => void;
  /** After Start over: move the focus to the heading, so keyboard users know where they are. */
  focusHeading?: boolean;
}

/** F1: choose a PDF, see it upload and get read, or see exactly what went wrong. */
export function UploadScreen({ onUploaded, focusHeading = false }: UploadScreenProps) {
  const [state, setState] = useState<UploadState>({ status: 'idle' });
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);

  /** A new file always replaces the one before: its upload, if still running, is cancelled. */
  function start(file: File) {
    controller.current?.abort();
    const problem = checkFile(file);
    if (problem) {
      setState({ status: 'error', file, error: problem });
      return;
    }
    const current = new AbortController();
    controller.current = current;

    uploadCv(
      file,
      (progress) => {
        if (current.signal.aborted) return;
        setState(
          progress.stage === 'uploading'
            ? { status: 'uploading', file, percent: progress.percent }
            : { status: 'reading', file },
        );
      },
      current.signal,
    )
      .then((cv) => {
        if (!current.signal.aborted) onUploaded(cv);
      })
      .catch((error: unknown) => {
        if (current.signal.aborted) return;
        const apiError = error instanceof ApiRequestError ? error.apiError : UNEXPECTED_ERROR;
        setState({ status: 'error', file, error: apiError });
      });
  }

  return (
    <section className="card upload" aria-labelledby="upload-title">
      <h2 id="upload-title" className="upload__title" ref={heading} tabIndex={-1}>
        Upload your CV
      </h2>
      <Dropzone onFile={start} />

      {state.status !== 'idle' && (
        <p className="upload__file">
          <span className="upload__file-name">{state.file.name}</span>
          <span className="upload__file-size">{formatFileSize(state.file.size)}</span>
        </p>
      )}

      <div role="status" className="upload__progress">
        {state.status === 'uploading' && (
          <>
            <span>Uploading… {state.percent}%</span>
            <progress max={100} value={state.percent} aria-label="Upload progress" />
          </>
        )}
        {state.status === 'reading' && (
          <>
            <span>Reading your CV…</span>
            <progress aria-label="Reading your CV" />
          </>
        )}
      </div>

      {state.status === 'error' && (
        <ErrorAlert error={state.error} context="upload" onRetry={() => start(state.file)} />
      )}

      <p className="notice">
        Your CV stays in this browser tab only. It is deleted when you close the tab or press Start
        over. It is never stored on our server.
      </p>
    </section>
  );
}
