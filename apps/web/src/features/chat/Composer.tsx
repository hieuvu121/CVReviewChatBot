import { LIMITS } from '@cv-review/shared';
import { type FormEvent, type KeyboardEvent, useRef, useState } from 'react';

import sendIcon from '../../assets/icons/send.svg';
import sendDisabledIcon from '../../assets/icons/send-disabled.svg';
import stopIcon from '../../assets/icons/stop.svg';

/** The counter appears once a question uses this share of the limit. */
const COUNTER_FROM = 0.8;

interface ComposerProps {
  /** False until the review has loaded (the chat needs it), or after the daily limit. */
  enabled: boolean;
  /** Shown in the box while it is disabled. */
  closedReason?: string;
  /** A reply is streaming: one question at a time, and Send becomes Stop. */
  busy: boolean;
  onSend: (question: string) => void;
  onStop: () => void;
}

/**
 * The message box pinned under the conversation. Enter sends, Shift+Enter adds a line, and
 * Enter while an input method is composing (e.g. Vietnamese Telex) never sends. While a reply
 * streams, Send becomes Stop in the same place, and Escape stops too.
 */
export function Composer({
  enabled,
  closedReason = 'The chat opens when your review is ready',
  busy,
  onSend,
  onStop,
}: ComposerProps) {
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
    if (event.key === 'Escape' && busy) {
      event.preventDefault();
      onStop();
      return;
    }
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
      <div className={`composer__field${enabled ? '' : ' composer__field--disabled'}`}>
        <textarea
          id="chat-question"
          ref={field}
          rows={1}
          value={question}
          disabled={!enabled}
          placeholder={enabled ? 'Ask about your CV…' : closedReason}
          aria-describedby={tooLong ? 'chat-question-counter' : undefined}
          onChange={(event) => {
            setQuestion(event.target.value);
            resize();
          }}
          onKeyDown={handleKeyDown}
        />
        {busy ? (
          <button type="button" className="send-button send-button--stop" onClick={onStop}>
            <img className="icon" src={stopIcon} width={20} height={20} alt="" />
            <span className="visually-hidden">Stop reply</span>
          </button>
        ) : (
          <button type="submit" className="send-button" disabled={!canSend}>
            <img
              className="icon"
              src={canSend ? sendIcon : sendDisabledIcon}
              width={20}
              height={20}
              alt=""
            />
            <span className="visually-hidden">Send question</span>
          </button>
        )}
      </div>
      {length >= LIMITS.questionMaxChars * COUNTER_FROM ? (
        <p
          id="chat-question-counter"
          className={`composer__meta${tooLong ? ' composer__meta--over' : ''}`}
        >
          {length} / {LIMITS.questionMaxChars} <span className="visually-hidden">characters</span>
          {tooLong && ' — shorten your question'}
        </p>
      ) : (
        <p className="composer__meta composer__hint" aria-hidden="true">
          Enter to send · Shift+Enter for a new line
        </p>
      )}
    </form>
  );
}
