import type { AIProvider, AIRequest, AIResult, AIStreamChunk } from '../ai-provider.js';
import { sleep } from './abortable-sleep.js';
import { RETRY_POLICY, type RetryPolicy, retryDelay } from './retry-policy.js';

interface RetryingProviderOptions {
  policy?: RetryPolicy;
  /** Replaced in tests. */
  random?: () => number;
}

/**
 * Wraps one chain entry and retries it after a temporary failure (F4 4.2, 4.3).
 * Moving on to another entry is the FallbackProvider's job, not this one's.
 */
export class RetryingProvider implements AIProvider {
  private readonly policy: RetryPolicy;
  private readonly random: () => number;

  constructor(
    private readonly inner: AIProvider,
    options: RetryingProviderOptions = {},
  ) {
    this.policy = options.policy ?? RETRY_POLICY;
    this.random = options.random ?? Math.random;
  }

  async generate(request: AIRequest): Promise<AIResult> {
    const startedAt = Date.now();
    for (let retries = 0; ; retries += 1) {
      try {
        return await this.inner.generate(request);
      } catch (error) {
        await this.waitBeforeRetry(error, retries, startedAt, request.signal);
      }
    }
  }

  /** Retries only before the first token: after that the user has seen part of the reply. */
  async *stream(request: AIRequest): AsyncGenerator<AIStreamChunk> {
    const startedAt = Date.now();
    for (let retries = 0; ; retries += 1) {
      let sentToken = false;
      try {
        for await (const chunk of this.inner.stream(request)) {
          sentToken ||= chunk.type === 'token';
          yield chunk;
        }
        return;
      } catch (error) {
        if (sentToken) {
          throw error;
        }
        await this.waitBeforeRetry(error, retries, startedAt, request.signal);
      }
    }
  }

  /** Waits when a retry is allowed; otherwise throws the error on to the caller. */
  private async waitBeforeRetry(
    error: unknown,
    retries: number,
    startedAt: number,
    signal: AbortSignal,
  ): Promise<void> {
    const attempt = { retriesSoFar: retries, elapsedMs: Date.now() - startedAt };
    const delay = retryDelay(error, attempt, this.policy, this.random);
    if (delay === undefined) {
      throw error;
    }
    await sleep(delay, signal);
  }
}
