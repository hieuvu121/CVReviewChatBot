import type { AiMeta, Usage } from '@cv-review/shared';

import type { AIProvider, AIRequest, AIResult, AIStreamChunk } from '../ai-provider.js';
import { AbortedError, AIError, ProviderError, TimeoutError } from '../ai-errors.js';
import { parseCompletion } from './completion-response.js';
import { readErrorBody, toHttpError } from './http-error.js';
import { isCutOff } from './provider-usage.js';
import { parseRateLimitHeaders } from './rate-limit-headers.js';
import { readSseData } from './sse-reader.js';
import { STREAM_TIMEOUTS, StreamDeadline, type StreamTimeouts } from './stream-deadline.js';
import { parseStreamChunk } from './stream-chunk.js';

/** Per-attempt limit for a reply that is not streamed (the review), F4 4.1. */
export const GENERATE_TIMEOUT_MS = 25_000;

export interface OpenAICompatibleConfig {
  /** For metadata and logs only; the adapter never branches on it. */
  provider: string;
  model: string;
  /** e.g. https://api.groq.com/openai/v1 */
  baseUrl: string;
  apiKey: string;
  /** Provider-specific body fields from the provider's config; cannot override the common ones. */
  extraParams?: Record<string, unknown>;
  generateTimeoutMs?: number;
  /** Overrides for tests; defaults are STREAM_TIMEOUTS (F4 4.1). */
  streamTimeouts?: Partial<StreamTimeouts>;
  /** Replaced in tests; defaults to the global fetch. */
  fetch?: typeof fetch;
  now?: () => Date;
}

/** One `provider:model` chain entry, spoken to over the OpenAI-compatible chat completions API. */
export class OpenAICompatibleProvider implements AIProvider {
  private readonly source: string;

  constructor(private readonly config: OpenAICompatibleConfig) {
    this.source = `${config.provider}:${config.model}`;
  }

  /**adapter for backend called */
  async generate(request: AIRequest): Promise<AIResult> {
    if (request.signal.aborted) {
      throw new AbortedError(`${this.source} call cancelled before it started`);
    }
    const timeoutMs = this.config.generateTimeoutMs ?? GENERATE_TIMEOUT_MS;
    // The per-attempt timeout is created here, next to fetch, so the two abort causes
    // can be told apart: the caller's signal → AbortedError, this timeout → TimeoutError.
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = AbortSignal.any([request.signal, timeoutSignal]);

    try {
      const response = await this.send(request, signal, false);
      const completion = parseCompletion(await readJson(response, this.source), this.source);
      return { text: completion.text, meta: this.buildMeta(response, completion.usage) };
    } catch (error) {
      const timedOut = timeoutSignal.aborted ? `gave no reply within ${timeoutMs} ms` : undefined;
      throw this.toAIError(error, request.signal, timedOut);
    }
  }

  /**
   * Streams a chat reply. The time limits are created here, next to fetch (F4 4.1).
   * They keep running while the caller handles a token; writing it out is fast.
   */
  async *stream(request: AIRequest): AsyncGenerator<AIStreamChunk> {
    if (request.signal.aborted) {
      throw new AbortedError(`${this.source} call cancelled before it started`);
    }
    const deadline = new StreamDeadline({ ...STREAM_TIMEOUTS, ...this.config.streamTimeouts });
    const signal = AbortSignal.any([request.signal, deadline.signal]);
    let finishReason: string | undefined;
    let usage: Usage | null = null;
    let sentText = false;

    try {
      const response = await this.send(request, signal, true);
      if (!response.body) {
        throw new ProviderError(`${this.source} sent a stream without a body`, { retryable: true });
      }
      for await (const data of readSseData(response.body)) {
        const chunk = parseStreamChunk(data, this.source);
        deadline.chunkReceived();
        usage = chunk.usage ?? usage;
        finishReason = chunk.finishReason ?? finishReason;
        if (chunk.text !== '') {
          sentText = true;
          yield { type: 'token', text: chunk.text };
        }
      }
      if (finishReason === undefined) {
        throw new ProviderError(`${this.source} stream ended before the reply finished`, {
          retryable: true,
        });
      }
      if (!sentText) {
        throw new ProviderError(`${this.source} sent an empty reply`, { retryable: false });
      }
      const meta = this.buildMeta(response, usage);
      yield isCutOff(finishReason)
        ? { type: 'done', meta, truncated: true }
        : { type: 'done', meta };
    } catch (error) {
      throw this.toAIError(error, request.signal, deadline.expired);
    } finally {
      // Also runs when the caller stops reading early; readSseData has cancelled the body.
      deadline.clear();
    }
  }

  /** Sends the request; a non-2xx answer becomes a typed error (F4 2, 4.4). */
  private async send(request: AIRequest, signal: AbortSignal, stream: boolean): Promise<Response> {
    const fetchFunction = this.config.fetch ?? fetch;
    const body = {
      ...this.config.extraParams,
      model: this.config.model,
      messages: request.messages,
      max_tokens: request.maxTokens,
      temperature: request.temperature,
      stream,
      ...(stream ? { stream_options: { include_usage: true } } : {}),
      ...(request.json ? { response_format: { type: 'json_object' } } : {}),
    };
    const response = await fetchFunction(
      `${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal,
      },
    );
    if (!response.ok) {
      const bodyText = await readErrorBody(response);
      throw toHttpError(response.status, response.headers, bodyText, this.source, this.now());
    }
    return response;
  }

  private buildMeta(response: Response, usage: Usage | null): AiMeta {
    return {
      provider: this.config.provider,
      model: this.config.model,
      usage,
      rateLimit: parseRateLimitHeaders(response.headers, this.now()),
    };
  }

  /**
   * One rule for both methods: the caller's abort → AbortedError (never retried); our own
   * time limit → TimeoutError; typed errors pass through; anything else (network) → retryable.
   */
  private toAIError(error: unknown, callerSignal: AbortSignal, timedOut: string | undefined) {
    if (callerSignal.aborted) {
      return new AbortedError(`${this.source} call cancelled by the caller`, { cause: error });
    }
    if (timedOut !== undefined) {
      return new TimeoutError(`${this.source} ${timedOut}`, { cause: error });
    }
    if (error instanceof AIError) {
      return error;
    }
    return new ProviderError(`${this.source} request failed`, { retryable: true, cause: error });
  }

  private now(): Date {
    return this.config.now?.() ?? new Date();
  }
}

/** A body that is not JSON is a format problem, not a network one. */
async function readJson(response: Response, source: string): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new ProviderError(`${source} sent a body that is not JSON`, {
      retryable: false,
      cause: error,
    });
  }
}
