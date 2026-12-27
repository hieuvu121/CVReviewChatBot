import type { Request, Response } from 'express';

/**
 * Aborts when the client goes away before the response is finished (tab closed, Stop),
 * so the upstream AI call stops and no quota is wasted.
 */
export function abortWhenClientLeaves(_request: Request, response: Response): AbortSignal {
  const controller = new AbortController();
  response.on('close', () => {
    if (!response.writableFinished) controller.abort();
  });
  return controller.signal;
}
