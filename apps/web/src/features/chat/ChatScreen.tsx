import type { CvExtractResponse, Review } from '@cv-review/shared';
import { useState } from 'react';

import { ReviewPanel } from '../review/ReviewPanel';
import { CvSummary } from '../upload/CvSummary';
import './Chat.css';
import { Composer } from './Composer';
import type { ChatEntry } from './chat-entries';
import { MessageList } from './MessageList';
import { SuggestedQuestions } from './SuggestedQuestions';
import { useAutoScroll } from './useAutoScroll';
import { useChat } from './useChat';

/** What the screen-reader status says about the latest reply; errors speak for themselves. */
function announcement(entries: ChatEntry[]): string {
  const last = entries.at(-1);
  if (last?.role !== 'assistant') return '';
  const messages: Partial<Record<typeof last.status, string>> = {
    streaming: 'The editor is replying.',
    complete: 'Reply finished.',
    truncated: 'Reply cut off.',
    stopped: 'Reply stopped.',
  };
  return messages[last.status] ?? '';
}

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
  const {
    ref: conversationRef,
    following,
    onScroll,
    scrollToLatest,
  } = useAutoScroll({
    streaming: chat.isStreaming,
    content: chat.entries,
  });

  /** A new question always jumps to the bottom and follows its reply. */
  function send(question: string) {
    chat.send(question);
    requestAnimationFrame(scrollToLatest);
  }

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
      <main className="conversation" ref={conversationRef} onScroll={onScroll}>
        <div className="conversation__column">
          <CvSummary cv={cv} />
          <p className="notice">
            Your CV and this chat stay in this browser tab only. They are deleted when you close the
            tab or press Start over.
          </p>
          <ReviewPanel cvText={cv.cvText} onReady={setReview} />
          {review && chat.entries.length === 0 && (
            <SuggestedQuestions
              questions={review.suggestedQuestions ?? []}
              disabled={chat.isStreaming}
              onAsk={send}
            />
          )}
          <MessageList entries={chat.entries} onRetry={chat.retry} />
        </div>
      </main>
      <div className="composer-bar">
        {chat.isStreaming && !following && (
          <button type="button" className="button latest" onClick={scrollToLatest}>
            <span aria-hidden="true">↓</span> Latest
          </button>
        )}
        <Composer
          enabled={review !== undefined}
          busy={chat.isStreaming}
          onSend={send}
          onStop={chat.stop}
        />
        <p role="status" className="visually-hidden">
          {announcement(chat.entries)}
        </p>
      </div>
    </div>
  );
}
