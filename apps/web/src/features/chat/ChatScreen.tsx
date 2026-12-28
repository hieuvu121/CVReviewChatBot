import type { CvExtractResponse, Review } from '@cv-review/shared';
import { useCallback, useState } from 'react';

import arrowDownIcon from '../../assets/icons/arrow-down.svg';
import { alertContent } from '../../components/alert-content';
import { ReviewPanel } from '../review/ReviewPanel';
import { CvSummary } from '../upload/CvSummary';
import './Chat.css';
import { Composer } from './Composer';
import type { ChatEntry } from './chat-entries';
import { MessageList } from './MessageList';
import { SuggestedQuestions } from './SuggestedQuestions';
import { TopBar } from './TopBar';
import { useAutoScroll } from './useAutoScroll';
import { useChat } from './useChat';

/** What the screen-reader status says about the latest reply; errors speak for themselves. */
function announcement(entries: ChatEntry[]): string {
  const last = entries.at(-1);
  if (last?.role !== 'assistant') return '';
  const messages: Partial<Record<typeof last.status, string>> = {
    streaming: 'Waiting for reply',
    complete: 'Reply finished',
    truncated: 'Reply cut off',
    stopped: 'Reply stopped',
  };
  return messages[last.status] ?? '';
}

/** The last reply failed on the daily limit: no point asking again today (F7 6). */
function reachedDailyLimit(entries: ChatEntry[]): boolean {
  const last = entries.at(-1);
  if (last?.role !== 'assistant' || !last.error) return false;
  return alertContent(last.error, 'chat').kind === 'daily-limit';
}

/** Why the composer is closed, short enough for one line on a 360 px phone (F7 6). */
function closedReason(dailyLimit: boolean, reviewFailed: boolean): string | undefined {
  if (dailyLimit) return 'You can ask again tomorrow';
  if (reviewFailed) return 'Start over to upload a CV';
  return undefined;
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
  const [reviewFailed, setReviewFailed] = useState(false);
  const markReviewFailed = useCallback(() => setReviewFailed(true), []);
  const chat = useChat({ cvText: cv.cvText, review });
  const dailyLimit = reachedDailyLimit(chat.entries);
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
      <TopBar fileName={cv.fileName} onStartOver={onStartOver} />
      <main className="conversation" ref={conversationRef} onScroll={onScroll}>
        <div className="conversation__column">
          <CvSummary cv={cv} />
          <ReviewPanel cvText={cv.cvText} onReady={setReview} onFinalError={markReviewFailed} />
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
          <button type="button" className="latest" onClick={scrollToLatest}>
            <img className="icon" src={arrowDownIcon} width={20} height={20} alt="" />
            Latest
          </button>
        )}
        <Composer
          enabled={review !== undefined && !dailyLimit}
          closedReason={closedReason(dailyLimit, reviewFailed)}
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
