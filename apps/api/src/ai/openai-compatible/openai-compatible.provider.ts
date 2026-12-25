import type { AIProvider, AIRequest, AIResult, AIStreamChunk } from '../ai-provider.js';
import { AbortedError, AIError, ProviderError, TimeoutError } from '../ai-errors.js';
import { parseCompletion } from './completion-response.js';
import { parseRateLimitHeaders } from './rate-limit-headers.js';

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
      const response = await this.post(request, signal);
      if (!response.ok) {
        // Full status mapping (429, 401/403/404, other 400s, 5xx) comes in step 3.2b.
        throw new ProviderError(`${this.source} answered HTTP ${response.status}`, {
          retryable: response.status >= 500,
        });
      }
      const completion = parseCompletion(await readJson(response, this.source), this.source);
      const now = this.config.now?.() ?? new Date();
      return {
        text: completion.text,
        meta: {
          provider: this.config.provider,
          model: this.config.model,
          usage: completion.usage,
          rateLimit: parseRateLimitHeaders(response.headers, now),
        },
      };
    } catch (error) {
      if (request.signal.aborted) {
        throw new AbortedError(`${this.source} call cancelled by the caller`, { cause: error });
      }
      if (timeoutSignal.aborted) {
        throw new TimeoutError(`${this.source} gave no reply within ${timeoutMs} ms`, {
          cause: error,
        });
      }
      if (error instanceof AIError) {
        throw error;
      }
      throw new ProviderError(`${this.source} request failed`, { retryable: true, cause: error });
    }
  }

  stream(): AsyncIterable<AIStreamChunk> {
    throw new ProviderError(`${this.source} streaming is not built yet (step 3.3)`, {
      retryable: false,
    });
  }

  private post(request: AIRequest, signal: AbortSignal): Promise<Response> {
    const fetchFunction = this.config.fetch ?? fetch;
    const body = {
      ...this.config.extraParams,
      model: this.config.model,
      messages: request.messages,
      max_tokens: request.maxTokens,
      temperature: request.temperature,
      stream: false,
      ...(request.json ? { response_format: { type: 'json_object' } } : {}),
    };
    return fetchFunction(`${this.config.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });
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
