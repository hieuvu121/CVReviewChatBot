import type { ChatEntry } from './chat-entries';

/** The follow-up questions and replies, in order. Text keeps its line breaks. */
export function MessageList({ entries }: { entries: ChatEntry[] }) {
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
          <li key={entry.id} className="message message--assistant">
            <p className="message__label">Editor</p>
            <div className="message__text">{entry.content}</div>
          </li>
        ),
      )}
    </ol>
  );
}
