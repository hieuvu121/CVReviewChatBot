import { Logger, type LoggerService } from '@nestjs/common';

import type { AIProvider, AIRequest, AIResult, AIStreamChunk } from '../ai-provider.js';
import { AbortedError, AIError, AIUnavailableError } from '../ai-errors.js';
import { aggregateFailure } from './aggregate-failure.js';
import { REQUEST_DEADLINES, RequestDeadline } from './request-deadline.js';

export interface ChainEntry {
  /** `provider:model`, for logs only. */
  name: string;
  /** Usually a RetryingProvider around the adapter. */
  provider: AIProvider;
}

interface FallbackProviderOptions {
  deadlines?: { generateMs: number; firstTokenMs: number };
  /** Replaced in tests. */
  logger?: Pick<LoggerService, 'warn'>;
}

/**
 * Walks the chain in order until one entry answers (DECISIONS.md → AI layer, F4).
 * Every entry and retry shares one whole-request deadline.
 */
export class FallbackProvider implements AIProvider {
  private readonly deadlines: { generateMs: number; firstTokenMs: number };
  private readonly logger: Pick<LoggerService, 'warn'>;

  constructor(
    private readonly entries: ChainEntry[],
    options: FallbackProviderOptions = {},
  ) {
    if (entries.length === 0) {
      throw new Error('FallbackProvider needs at least one chain entry');
    }
    this.deadlines = options.deadlines ?? REQUEST_DEADLINES;
    this.logger = options.logger ?? new Logger('AI');
  }

  async generate(request: AIRequest): Promise<AIResult> {
    const deadline = new RequestDeadline(request.signal, this.deadlines.generateMs);
    const failures: AIError[] = [];
    try {
      for (const entry of this.inOrder(request)) {
        try {
          return await entry.provider.generate({ ...request, signal: deadline.signal });
        } catch (error) {
          this.recordOrRethrow(entry, error, failures, request.signal, deadline);
        }
      }
      throw aggregateFailure(failures);
    } finally {
      deadline.clear();
    }
  }

  /** Falls back only before the first token: after that the user has seen part of the reply. */
  async *stream(request: AIRequest): AsyncGenerator<AIStreamChunk> {
    const deadline = new RequestDeadline(request.signal, this.deadlines.firstTokenMs);
    const failures: AIError[] = [];
    try {
      for (const entry of this.inOrder(request)) {
        let sentToken = false;
        try {
          for await (const chunk of entry.provider.stream({
            ...request,
            signal: deadline.signal,
          })) {
            if (!sentToken && chunk.type === 'token') {
              sentToken = true;
              deadline.clear();
            }
            yield chunk;
          }
          return;
        } catch (error) {
          if (sentToken) {
            throw error;
          }
          this.recordOrRethrow(entry, error, failures, request.signal, deadline);
        }
      }
      throw aggregateFailure(failures);
    } finally {
      deadline.clear();
    }
  }

  /** The chain order, with `request.avoidEntry` moved to the end when it is in the chain. */
  private inOrder(request: AIRequest): ChainEntry[] {
    const avoided = this.entries.filter((entry) => entry.name === request.avoidEntry);
    return [...this.entries.filter((entry) => entry.name !== request.avoidEntry), ...avoided];
  }

  /** Keeps a provider failure and moves on; anything else ends the request at once. */
  private recordOrRethrow(
    entry: ChainEntry,
    error: unknown,
    failures: AIError[],
    callerSignal: AbortSignal,
    deadline: RequestDeadline,
  ): void {
    if (callerSignal.aborted) {
      throw new AbortedError('cancelled by the caller', { cause: error });
    }
    if (deadline.expired) {
      throw new AIUnavailableError('whole-request deadline passed', {
        reason: 'temporarily_unavailable',
        cause: [...failures, error],
      });
    }
    // Not a provider failure: a bug, which fallback must not hide.
    if (!(error instanceof AIError) || error instanceof AbortedError) {
      throw error;
    }
    // Messages hold provider, model and status only; `cause` may hold provider data.
    this.logger.warn(`AI chain entry ${entry.name} failed: ${error.name}: ${error.message}`);
    failures.push(error);
  }
}
