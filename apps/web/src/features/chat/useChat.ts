import type { Review } from '@cv-review/shared';
import { useEffect, useRef, useState } from 'react';

import { UNEXPECTED_ERROR } from '../../api/api-error';
import { chatSession } from '../../session/session-store';
import {
  type AssistantEntry,
  type ChatEntry,
  NO_USAGE,
  addUsage,
  historyFor,
  restoreEntries,
} from './chat-entries';
import { type ChatStreamEnd, streamChat } from './stream-chat';

/** Tokens are shown in batches: ~20 renders a second instead of one per token. */
export const TOKEN_BATCH_MS = 50;
/** While a reply streams, the chat is saved at most this often (F3-chat.md → 6). */
export const SAVE_EVERY_MS = 500;

export interface Chat {
  entries: ChatEntry[];
  isStreaming: boolean;
  send: (question: string) => void;
  stop: () => void;
  /** Asks the question of a `failed` or `interrupted` reply again, in its place. */
  retry: (assistantId: string) => void;
}

const newId = () => crypto.randomUUID();

/** The entries and their statuses, without the text: changes when a save must not wait. */
const statusShape = (entries: readonly ChatEntry[]) =>
  entries.map((entry) => (entry.role === 'assistant' ? entry.status : 'user')).join(',');

/** How a reply that ended badly is kept: text stays (interrupted), unless it was hijacked. */
function failedEntry(entry: AssistantEntry, end: Extract<ChatStreamEnd, { type: 'error' }>) {
  // Mid-stream `ai_invalid_output` means the canary appeared: the text came from a hijacked answer.
  const keepText = entry.content !== '' && end.error.type !== 'ai_invalid_output';
  return {
    ...entry,
    content: keepText ? entry.content : '',
    status: keepText ? ('interrupted' as const) : ('failed' as const),
    error: end.error,
  };
}

/**
 * The follow-up chat (F3-chat.md → 6): one reply at a time, kept in `sessionStorage`.
 * An error only changes its own reply, so the conversation is never lost.
 */
export function useChat({ cvText, review }: { cvText: string; review?: Review }): Chat {
  const [stored] = useState(() => chatSession.read());
  const [entries, setEntries] = useState<ChatEntry[]>(() => restoreEntries(stored?.entries ?? []));
  const usage = useRef(stored?.usage ?? NO_USAGE);
  const controller = useRef<AbortController | null>(null);
  const pendingText = useRef('');
  const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSaved = useRef({ at: 0, shape: '' });
  const isStreaming = entries.some(
    (entry) => entry.role === 'assistant' && entry.status === 'streaming',
  );

  function updateAssistant(id: string, change: (entry: AssistantEntry) => AssistantEntry) {
    setEntries((list) =>
      list.map((entry) => (entry.id === id && entry.role === 'assistant' ? change(entry) : entry)),
    );
  }

  /** Moves the batched tokens into the reply now. */
  function flushTokens(id: string) {
    clearTimeout(flushTimer.current);
    flushTimer.current = undefined;
    const text = pendingText.current;
    pendingText.current = '';
    if (text !== '') updateAssistant(id, (entry) => ({ ...entry, content: entry.content + text }));
  }

  function finish(id: string, end: ChatStreamEnd) {
    flushTokens(id);
    if (end.type === 'done') {
      usage.current = addUsage(usage.current, end.done.usage);
      const status = end.done.truncated ? 'truncated' : 'complete';
      updateAssistant(id, (entry) => ({ ...entry, status }));
    } else {
      updateAssistant(id, (entry) => failedEntry(entry, end));
    }
  }

  function ask(question: string, history: ChatEntry[], assistantId: string, about: Review) {
    const current = new AbortController();
    controller.current = current;
    pendingText.current = '';
    const onToken = (text: string) => {
      pendingText.current += text;
      flushTimer.current ??= setTimeout(() => flushTokens(assistantId), TOKEN_BATCH_MS);
    };
    streamChat(
      { cvText, review: about, history: historyFor(history), question },
      { signal: current.signal, onToken },
    )
      .then((end) => {
        if (!current.signal.aborted) finish(assistantId, end);
      })
      .catch(() => {
        // streamChat rejects only when stopped, which stop() has already handled.
        if (!current.signal.aborted)
          finish(assistantId, { type: 'error', error: UNEXPECTED_ERROR });
      })
      .finally(() => {
        if (controller.current === current) controller.current = null;
      });
  }

  function send(question: string) {
    const text = question.trim();
    // The chat needs the review: the composer stays disabled until it has loaded.
    if (text === '' || isStreaming || !review) return;
    const assistantId = newId();
    setEntries([
      ...entries,
      { id: newId(), role: 'user', content: text },
      { id: assistantId, role: 'assistant', content: '', status: 'streaming' },
    ]);
    ask(text, entries, assistantId, review);
  }

  function stop() {
    controller.current?.abort();
    controller.current = null;
    clearTimeout(flushTimer.current);
    flushTimer.current = undefined;
    const text = pendingText.current;
    pendingText.current = '';
    setEntries((list) =>
      list.map((entry) =>
        entry.role === 'assistant' && entry.status === 'streaming'
          ? { ...entry, content: entry.content + text, status: 'stopped' }
          : entry,
      ),
    );
  }

  function retry(assistantId: string) {
    const index = entries.findIndex((entry) => entry.id === assistantId);
    const question = entries[index - 1];
    if (isStreaming || !review || index < 1 || question?.role !== 'user') return;
    const replacementId = newId();
    setEntries(
      entries.map((entry) =>
        entry.id === assistantId
          ? { id: replacementId, role: 'assistant', content: '', status: 'streaming' }
          : entry,
      ),
    );
    ask(question.content, entries.slice(0, index - 1), replacementId, review);
  }

  // Saves at once when an entry is added or changes status; text arriving while a reply
  // streams is saved at most every SAVE_EVERY_MS.
  useEffect(() => {
    const shape = statusShape(entries);
    const save = () => {
      chatSession.write({ entries, usage: usage.current });
      lastSaved.current = { at: Date.now(), shape };
    };
    const onlyNewText = isStreaming && shape === lastSaved.current.shape;
    const wait = onlyNewText ? SAVE_EVERY_MS - (Date.now() - lastSaved.current.at) : 0;
    if (wait <= 0) {
      save();
      return;
    }
    const timer = setTimeout(save, wait);
    return () => clearTimeout(timer);
  }, [entries, isStreaming]);

  // Leaving the chat (Start over, closing the view) stops a reply still streaming.
  useEffect(
    () => () => {
      controller.current?.abort();
      clearTimeout(flushTimer.current);
    },
    [],
  );

  return { entries, isStreaming, send, stop, retry };
}
