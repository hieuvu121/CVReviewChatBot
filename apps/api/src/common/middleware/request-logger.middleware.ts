import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { getRequestId } from './request-id.middleware.js';

const logger = new Logger('Http');

/** Full path without the query string; `request.path` drops the `/api` prefix on unmatched routes. */
export function getRequestPath(request: Request): string {
  return request.originalUrl.split('?')[0] ?? request.originalUrl;
}

/** One line per request: method, path, status, duration and request id. Never bodies. */
export function requestLoggerMiddleware(request: Request, response: Response, next: NextFunction) {
  const startedAt = Date.now();
  response.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    logger.log(
      `${request.method} ${getRequestPath(request)} ${response.statusCode} ${durationMs}ms requestId=${getRequestId(request)}`,
    );
  });
  next();
}
