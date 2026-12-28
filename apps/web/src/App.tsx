import type { CvExtractResponse } from '@cv-review/shared';
import { useState } from 'react';

import { BrandMark } from './components/BrandMark';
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
    <div className="upload-page">
      <header className="upload-page__header">
        <BrandMark />
      </header>
      <UploadScreen onUploaded={handleUploaded} focusHeading={startedOver} />
    </div>
  );
}
