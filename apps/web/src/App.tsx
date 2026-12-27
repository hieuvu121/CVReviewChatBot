import type { CvExtractResponse } from '@cv-review/shared';
import { useState } from 'react';

import { ReviewPanel } from './features/review/ReviewPanel';
import { CvSummary } from './features/upload/CvSummary';
import { UploadScreen } from './features/upload/UploadScreen';
import { clearSession, cvSession } from './session/session-store';

export function App() {
  const [cv, setCv] = useState<CvExtractResponse | undefined>(() => cvSession.read());

  function handleUploaded(uploaded: CvExtractResponse) {
    cvSession.write(uploaded);
    setCv(uploaded);
  }

  function startOver() {
    clearSession();
    setCv(undefined);
  }

  return (
    <div className="page">
      <header className="masthead">
        <p className="masthead__kicker">CV Feedback</p>
        <h1>Get your CV read like an editor would.</h1>
        <p className="masthead__lede">
          Upload a PDF. You get three strengths, three fixes and rewritten bullet points, then you
          can ask follow-up questions.
        </p>
      </header>
      <main className="page__main">
        {cv ? (
          <>
            <CvSummary cv={cv} />
            <ReviewPanel cvText={cv.cvText} />
            <button type="button" className="button button--quiet" onClick={startOver}>
              Start over
            </button>
          </>
        ) : (
          <UploadScreen onUploaded={handleUploaded} />
        )}
      </main>
    </div>
  );
}
