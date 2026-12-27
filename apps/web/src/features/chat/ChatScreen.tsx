import type { CvExtractResponse, Review } from '@cv-review/shared';
import { useState } from 'react';

import { ReviewPanel } from '../review/ReviewPanel';
import { CvSummary } from '../upload/CvSummary';
import './Chat.css';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { useChat } from './useChat';

interface ChatScreenProps {
  cv: CvExtractResponse;
  onStartOver: () => void;
}

/**
 * The app once a CV is uploaded (F3-chat.md → 7): a compact top bar, one scrolling
 * conversation (CV, review, then the chat) and the message box pinned at the bottom.
 */
export function ChatScreen({ cv, onStartOver }: ChatScreenProps) {
  const [review, setReview] = useState<Review | undefined>(undefined);
  const chat = useChat({ cvText: cv.cvText, review });

  return (
    <div className="chat-shell">
      <header className="topbar">
        <div className="topbar__inner">
          <h1 className="topbar__title">CV Feedback</h1>
          <button type="button" className="button button--quiet" onClick={onStartOver}>
            Start over
          </button>
        </div>
      </header>
      <main className="conversation">
        <div className="conversation__column">
          <CvSummary cv={cv} />
          <ReviewPanel cvText={cv.cvText} onReady={setReview} />
          <MessageList entries={chat.entries} />
        </div>
      </main>
      <div className="composer-bar">
        <Composer enabled={review !== undefined} busy={chat.isStreaming} onSend={chat.send} />
      </div>
    </div>
  );
}
