import { type ChatRequest, chatRequestSchema } from '@cv-review/shared';
import { Body, Controller, Logger, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';

import { toErrorResponse } from '../common/errors/to-error-response.js';
import { abortWhenClientLeaves } from '../common/http/abort-on-close.js';
import { endEventStream, startEventStream, writeEvent } from '../common/http/sse.js';
import { getRequestId } from '../common/middleware/request-id.middleware.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { AiRateLimitGuard } from '../rate-limit/rate-limit.guards.js';
import { ChatService } from './chat.service.js';

/**
 * `POST /api/chat` (docs/design/API.md): an SSE stream of `token` events, then one `done` or
 * `error`. Headers are sent only once the first event exists, so a failure before it is
 * still a normal JSON error with the right status (thrown to the exception filter).
 */
@Controller('chat')
export class ChatController {
  private readonly logger = new Logger('Chat');

  constructor(private readonly chatService: ChatService) {}

  @Post()
  @UseGuards(AiRateLimitGuard)
  async chat(
    @Body(new ZodValidationPipe(chatRequestSchema)) body: ChatRequest,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const requestId = getRequestId(request);
    const events = this.chatService.chat(body, {
      signal: abortWhenClientLeaves(request, response),
      requestId,
    });

    const first = await events.next();
    if (first.done) {
      // The client left before anything was produced: nothing to send.
      endEventStream(response);
      return;
    }

    startEventStream(response);
    writeEvent(response, first.value.event, first.value.data);
    try {
      for await (const event of events) {
        writeEvent(response, event.event, event.data);
      }
    } catch (error) {
      // The service turns expected failures into events; this is a bug. Headers are sent.
      this.logger.error(
        `chat stream failed requestId=${requestId}`,
        error instanceof Error ? error.stack : String(error),
      );
      writeEvent(response, 'error', toErrorResponse(error).body.error);
    }
    endEventStream(response);
  }
}
