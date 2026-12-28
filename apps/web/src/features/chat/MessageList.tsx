import type { ApiError } from '@cv-review/shared';

import infoIcon from '../../assets/icons/info-small.svg';
import stopIcon from '../../assets/icons/stop-small.svg';
import { ErrorAlert } from '../../components/ErrorAlert';
import { TypingDots } from '../../components/TypingDots';
import type { AssistantEntry, ChatEntry } from './chat-entries';
import { ReplyMarkdown } from './ReplyMarkdown';

/** A reply that was streaming when the page reloaded: it has no error of its own (F7 6). */
const RELOAD_INTERRUPTED: ApiError = {
  type: 'internal',
  message: 'This reply was cut short when the page reloaded. The rest of the chat is restored.',
  retryable: true,
};

interface MessageListProps {
  entries: ChatEntry[];
  onRetry: (assistantId: string) => void;
}

function ReplyNote({ icon, text }: { icon: string; text: string }) {
  return (
    <p className="message__note">
      <img className="icon" src={icon} width={16} height={16} alt="" />
      {text}
    </p>
  );
}

/** One reply: its text so far, and what happened to it (F3-chat.md → 7). */
function Reply({ entry, onRetry }: { entry: AssistantEntry; onRetry: (id: string) => void }) {
  const waiting = entry.status === 'streaming' && entry.content === '';
  const error = entry.status === 'interrupted' ? (entry.error ?? RELOAD_INTERRUPTED) : entry.error;
  return (
    <li className="message message--assistant">
      <span className="visually-hidden">AI: </span>
      {waiting && <TypingDots />}
      {entry.content !== '' && <ReplyMarkdown text={entry.content} />}
      {entry.status === 'stopped' && <ReplyNote icon={stopIcon} text="Stopped" />}
      {entry.status === 'truncated' && (
        <ReplyNote icon={infoIcon} text="Reply cut off — ask to continue" />
      )}
      {(entry.status === 'failed' || entry.status === 'interrupted') && error && (
        <ErrorAlert error={error} context="chat" onRetry={() => onRetry(entry.id)} />
      )}
    </li>
  );
}

/** The follow-up questions and replies, in order. Questions are plain text; replies Markdown. */
export function MessageList({ entries, onRetry }: MessageListProps) {
  if (entries.length === 0) return null;
  return (
    <ol className="messages" aria-label="Follow-up chat">
      {entries.map((entry) =>
        entry.role === 'user' ? (
          <li key={entry.id} className="message message--user">
            <span className="visually-hidden">You: </span>
            <p className="message__text">{entry.content}</p>
          </li>
        ) : (
          <Reply key={entry.id} entry={entry} onRetry={onRetry} />
        ),
      )}
    </ol>
  );
}
