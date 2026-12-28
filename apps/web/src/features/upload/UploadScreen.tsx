import type { ApiError, CvExtractResponse } from '@cv-review/shared';
import { useEffect, useRef, useState } from 'react';

import { ApiRequestError, UNEXPECTED_ERROR } from '../../api/api-error';
import lockIcon from '../../assets/icons/lock.svg';
import { ErrorAlert } from '../../components/ErrorAlert';
import { Dropzone } from './Dropzone';
import { checkFile } from './file-checks';
import { type UploadProgress as UploadStage, uploadCv } from './upload-cv';
import { UploadPreview } from './UploadPreview';
import { UploadProgress } from './UploadProgress';
import './UploadScreen.css';

type UploadState =
  | { status: 'idle' }
  | { status: 'busy'; file: File; progress: UploadStage }
  | { status: 'error'; file: File; error: ApiError };

interface UploadScreenProps {
  onUploaded: (cv: CvExtractResponse) => void;
  /** After Start over: move the focus to the heading, so keyboard users know where they are. */
  focusHeading?: boolean;
}

/** F1 (look: F7 3): choose a PDF, see it upload and get read, or see exactly what went wrong. */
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
    setState({ status: 'busy', file, progress: { stage: 'uploading', percent: 0 } });

    uploadCv(
      file,
      (progress) => {
        if (!current.signal.aborted) setState({ status: 'busy', file, progress });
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
    <main className="upload" aria-labelledby="upload-title">
      <div className="upload__intro">
        <h1 id="upload-title" className="upload__title" ref={heading} tabIndex={-1}>
          Get clear feedback on your CV
        </h1>
        <p className="upload__lede">
          Upload a PDF and get a short verdict, three fixes in order and rewritten bullet points.
          Then ask follow-up questions.
        </p>
      </div>

      {state.status === 'busy' ? (
        <UploadProgress file={state.file} progress={state.progress} onFile={start} />
      ) : (
        <Dropzone onFile={start} />
      )}

      {state.status === 'error' && (
        <ErrorAlert error={state.error} context="upload" onRetry={() => start(state.file)} />
      )}
      {state.status === 'idle' && <UploadPreview />}

      <p className="notice upload__notice">
        <img className="icon" src={lockIcon} width={16} height={16} alt="" />
        Your CV stays in this browser tab only. It is deleted when you close the tab or press Start
        over.
      </p>
    </main>
  );
}
