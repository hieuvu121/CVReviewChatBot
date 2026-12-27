import { LIMITS } from '@cv-review/shared';
import { type FormEvent, type KeyboardEvent, useRef, useState } from 'react';

/** The counter appears once a question uses this share of the limit. */
const COUNTER_FROM = 0.8;

interface ComposerProps {
  /** False until the review has loaded: the chat needs it. */
  enabled: boolean;
  /** A reply is streaming: one question at a time. */
  busy: boolean;
  onSend: (question: string) => void;
}

/**
 * The message box pinned under the conversation. Enter sends, Shift+Enter adds a line, and
 * Enter while an input method is composing (e.g. Vietnamese Telex) never sends.
 */
export function Composer({ enabled, busy, onSend }: ComposerProps) {
  const [question, setQuestion] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const length = question.trim().length;
  const tooLong = length > LIMITS.questionMaxChars;
  const canSend = enabled && !busy && length > 0 && !tooLong;

  /** Grows with the text up to the CSS max height, then scrolls inside. */
  function resize() {
    const element = field.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }

  function send() {
    if (!canSend) return;
    onSend(question);
    setQuestion('');
    requestAnimationFrame(resize);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    send();
  }

  return (
    <form className="composer" onSubmit={handleSubmit}>
      <label htmlFor="chat-question" className="visually-hidden">
        Ask about your CV
      </label>
      <textarea
        id="chat-question"
        ref={field}
        rows={1}
        value={question}
        disabled={!enabled}
        placeholder={enabled ? 'Ask about your CV…' : 'The chat opens when the review is ready.'}
        aria-describedby={tooLong ? 'chat-question-counter' : undefined}
        onChange={(event) => {
          setQuestion(event.target.value);
          resize();
        }}
        onKeyDown={handleKeyDown}
      />
      <button type="submit" className="button" disabled={!canSend}>
        Send
      </button>
      {length >= LIMITS.questionMaxChars * COUNTER_FROM && (
        <p
          id="chat-question-counter"
          className={`composer__counter${tooLong ? ' composer__counter--over' : ''}`}
        >
          {length} / {LIMITS.questionMaxChars} characters
          {tooLong && ' — please shorten your question'}
        </p>
      )}
    </form>
  );
}
