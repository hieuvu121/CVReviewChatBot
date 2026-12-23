import { Catch, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

import { toErrorResponse } from '../errors/to-error-response.js';
import { getRequestId } from '../middleware/request-id.middleware.js';
import { getRequestPath } from '../middleware/request-logger.middleware.js';

/** Sends every error in the shared error format and logs metadata only. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const { status, body } = toErrorResponse(exception);

    const summary = `${request.method} ${getRequestPath(request)} -> ${status} ${body.error.type} requestId=${getRequestId(request)}`;
    if (status >= 500) {
      // Unexpected: log the stack so it can be fixed. Request bodies are never logged.
      this.logger.error(summary, exception instanceof Error ? exception.stack : String(exception));
    } else {
      this.logger.warn(summary);
    }

    if (body.error.retryAfter !== undefined) {
      response.setHeader('Retry-After', String(body.error.retryAfter));
    }
    response.status(status).json(body);
  }
}
