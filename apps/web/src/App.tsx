import type { CvExtractResponse } from '@cv-review/shared';
import { useState } from 'react';

import { ChatScreen } from './features/chat/ChatScreen';
import { UploadScreen } from './features/upload/UploadScreen';
import { clearSession, cvSession } from './session/session-store';

export function App() {
  const [cv, setCv] = useState<CvExtractResponse | undefined>(() => cvSession.read());
  const [startedOver, setStartedOver] = useState(false);

  function handleUploaded(uploaded: CvExtractResponse) {
    cvSession.write(uploaded);
    setCv(uploaded);
  }

  /** F6: deletes the CV, review and chat from this tab; open requests stop as the chat closes. */
  function startOver() {
    clearSession();
    setCv(undefined);
    setStartedOver(true);
  }

  if (cv) return <ChatScreen cv={cv} onStartOver={startOver} />;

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
        <UploadScreen onUploaded={handleUploaded} focusHeading={startedOver} />
      </main>
    </div>
  );
}
