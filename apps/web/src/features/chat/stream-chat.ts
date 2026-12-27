import {
  type ApiError,
  type ChatDoneEvent,
  type ChatRequest,
  chatStreamEventSchema,
} from '@cv-review/shared';

import { NETWORK_ERROR, UNEXPECTED_ERROR, apiErrorFromResponse } from '../../api/api-error';
import { SseParser } from './sse-parser';

/** How a chat reply ended. Text arrived through `onToken` before this. */
export type ChatStreamEnd =
  { type: 'done'; done: ChatDoneEvent } | { type: 'error'; error: ApiError };

/** The connection closed before `done` or `error`: part of a reply may be missing. */
export const INTERRUPTED_ERROR: ApiError = {
  type: 'internal',
  message: 'The connection was lost before the reply finished. Please try again.',
  retryable: true,
};

/**
 * `POST /api/chat` (docs/design/API.md): reads the SSE stream with `fetch` and calls `onToken`
 * for each piece of text. Resolves with how the reply ended, error included; rejects only
 * when `signal` aborts (Stop), with the AbortError from `fetch`.
 */
export async function streamChat(
  request: ChatRequest,
  { signal, onToken }: { signal: AbortSignal; onToken: (text: string) => void },
): Promise<ChatStreamEnd> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(request),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return { type: 'error', error: NETWORK_ERROR };
  }

  // Errors before the stream starts are plain JSON (API.md → POST /api/chat).
  if (!response.ok || !response.body) {
    return { type: 'error', error: apiErrorFromResponse(response.status, await response.text()) };
  }
  return readEvents(response.body, signal, onToken);
}

async function readEvents(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onToken: (text: string) => void,
): Promise<ChatStreamEnd> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = new SseParser();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { type: 'error', error: INTERRUPTED_ERROR };
      // `stream: true` keeps a UTF-8 character split between two chunks in one piece.
      for (const message of parser.push(decoder.decode(value, { stream: true }))) {
        const event = parseEvent(message.event, message.data);
        if (!event) return { type: 'error', error: UNEXPECTED_ERROR };
        if (event.event === 'token') onToken(event.data.text);
        if (event.event === 'done') return { type: 'done', done: event.data };
        if (event.event === 'error') return { type: 'error', error: event.data };
      }
    }
  } catch (error) {
    if (signal.aborted) throw error;
    return { type: 'error', error: INTERRUPTED_ERROR };
  } finally {
    // Stops the download when we return early; harmless when the stream already ended.
    reader.cancel().catch(() => undefined);
  }
}

function parseEvent(event: string, data: string) {
  try {
    const parsed = chatStreamEventSchema.safeParse({ event, data: JSON.parse(data) as unknown });
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
