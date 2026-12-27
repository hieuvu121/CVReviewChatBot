import type { Response } from 'express';

/**
 * Server-sent events over a plain HTTP response (DECISIONS → Streaming). Never compressed:
 * compression buffers output, so tokens would arrive in bursts (F3-chat.md → 4).
 */
export function startEventStream(response: Response): void {
  response.status(200);
  response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('X-Accel-Buffering', 'no');
  response.flushHeaders();
}

/** Writes one `event:` / `data:` block; does nothing once the client has gone away. */
export function writeEvent(response: Response, event: string, data: unknown): void {
  if (response.writableEnded || response.destroyed) return;
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function endEventStream(response: Response): void {
  if (!response.writableEnded) response.end();
}
