import type { ChatRequest, ChatStreamEvent } from '@cv-review/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { toAppErrorIfUnavailable } from '../ai/ai-app-error.js';
import { AIError } from '../ai/ai-errors.js';
import { AI_PROVIDER, type AIProvider, type AIStreamChunk } from '../ai/ai-provider.js';
import { AppError } from '../common/errors/app-error.js';
import { toErrorResponse } from '../common/errors/to-error-response.js';
import { CHAT_CALL, buildChatPrompt } from '../prompt/chat-prompt.js';
import { detectInjection } from '../security/injection-detector.js';
import { CanaryHoldback } from './canary-holdback.js';

export const CHAT_INVALID_OUTPUT_MESSAGE =
  'The AI returned an answer we could not use. Please try again.';

export const CHAT_INTERRUPTED_MESSAGE =
  'The AI stopped before the reply finished. Please try again.';

interface ChatContext {
  signal: AbortSignal;
  /** For logs only. */
  requestId: string;
}

/**
 * One streamed chat answer (docs/design/features/F3-chat.md → 3). Yields `token` events, then
 * exactly one `done` or `error`. A failure before any event is **thrown** instead, so the
 * endpoint can still answer with a JSON error. Ends quietly when the client goes away.
 * Logs metadata only, never the question, the history or the CV.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger('Chat');

  constructor(@Inject(AI_PROVIDER) private readonly ai: AIProvider) {}

  async *chat(
    request: ChatRequest,
    { signal, requestId }: ChatContext,
  ): AsyncGenerator<ChatStreamEvent> {
    const injection = detectInjection(request.question);
    if (injection.flagged) {
      this.logger.warn(
        `security: injection patterns flagged in a question [${injection.patterns.join(', ')}] requestId=${requestId}`,
      );
    }

    const prompt = buildChatPrompt(request);
    const holdback = new CanaryHoldback(prompt.canary);
    const startedAt = Date.now();
    let sentText = false;

    /** Before any event the error is thrown (JSON response); after one it ends the stream. */
    const fail = (error: AppError): ChatStreamEvent => {
      if (!sentText) throw error;
      return { event: 'error', data: toErrorResponse(error).body.error };
    };
    const leaked = (): ChatStreamEvent => {
      this.logger.warn(`security: canary found in a chat reply requestId=${requestId}`);
      return fail(new AppError('ai_invalid_output', CHAT_INVALID_OUTPUT_MESSAGE));
    };

    try {
      for await (const chunk of this.ai.stream({
        messages: prompt.messages,
        maxTokens: CHAT_CALL.maxTokens,
        temperature: CHAT_CALL.temperature,
        signal,
      })) {
        const step = chunk.type === 'token' ? holdback.push(chunk.text) : holdback.flush();
        if (step.leaked) {
          yield leaked();
          // Stopping here stops reading, which cancels the upstream AI call.
          return;
        }
        if (step.text !== '') {
          sentText = true;
          yield { event: 'token', data: { text: step.text } };
        }
        if (chunk.type === 'done') {
          yield sentText ? this.done(chunk, startedAt, requestId) : fail(emptyReply());
          return;
        }
      }
    } catch (error) {
      if (signal.aborted) {
        this.logger.log(`chat stopped by the client requestId=${requestId}`);
        return;
      }
      // The text held back for the canary check is part of the partial reply the user keeps.
      const rest = holdback.flush();
      if (rest.leaked) {
        yield leaked();
        return;
      }
      if (rest.text !== '') {
        sentText = true;
        yield { event: 'token', data: { text: rest.text } };
      }
      yield fail(this.toAppError(error, requestId));
    }
  }

  private done(
    chunk: Extract<AIStreamChunk, { type: 'done' }>,
    startedAt: number,
    requestId: string,
  ): ChatStreamEvent {
    const { meta, truncated } = chunk;
    this.logger.log(
      `chat ${truncated ? 'truncated' : 'done'} provider=${meta.provider} model=${meta.model} ` +
        `outputTokens=${meta.usage?.outputTokens ?? '?'} durationMs=${Date.now() - startedAt} ` +
        `requestId=${requestId}`,
    );
    return { event: 'done', data: truncated ? { ...meta, truncated } : meta };
  }

  private toAppError(error: unknown, requestId: string): AppError {
    const mapped = toAppErrorIfUnavailable(error);
    if (mapped instanceof AppError) return mapped;
    if (error instanceof AIError) {
      // A provider failed after the first token: fallback is no longer possible (F4 4.2).
      this.logger.warn(`chat interrupted: ${error.name} requestId=${requestId}`);
      return new AppError('ai_unavailable', CHAT_INTERRUPTED_MESSAGE, {
        reason: 'temporarily_unavailable',
        cause: error,
      });
    }
    this.logger.error(
      `chat failed: unexpected error requestId=${requestId}`,
      error instanceof Error ? error.stack : String(error),
    );
    return new AppError('internal', 'Something went wrong on our side. Please try again.', {
      cause: error,
    });
  }
}

function emptyReply(): AppError {
  return new AppError('ai_invalid_output', CHAT_INVALID_OUTPUT_MESSAGE);
}
