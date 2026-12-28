import { ErrorAlert } from '../../components/ErrorAlert';
import type { AssistantEntry, ChatEntry } from './chat-entries';
import { ReplyMarkdown } from './ReplyMarkdown';

interface MessageListProps {
  entries: ChatEntry[];
  onRetry: (assistantId: string) => void;
}

function TypingIndicator() {
  return (
    <p className="typing">
      <span className="visually-hidden">The editor is replying</span>
      <span className="typing__dot" aria-hidden="true" />
      <span className="typing__dot" aria-hidden="true" />
      <span className="typing__dot" aria-hidden="true" />
    </p>
  );
}

/** One reply: its text so far, and what happened to it (F3-chat.md → 7). */
function Reply({ entry, onRetry }: { entry: AssistantEntry; onRetry: (id: string) => void }) {
  const waiting = entry.status === 'streaming' && entry.content === '';
  return (
    <li className="message message--assistant">
      <p className="message__label">Editor</p>
      {waiting && <TypingIndicator />}
      {entry.content !== '' && <ReplyMarkdown text={entry.content} />}
      {entry.status === 'stopped' && <p className="message__note">Stopped</p>}
      {entry.status === 'truncated' && (
        <p className="message__note">Reply cut off. Ask to continue.</p>
      )}
      {(entry.status === 'failed' || entry.status === 'interrupted') && entry.error && (
        <ErrorAlert error={entry.error} context="chat" onRetry={() => onRetry(entry.id)} />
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
