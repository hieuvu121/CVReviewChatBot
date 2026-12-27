import type { AiMeta } from '@cv-review/shared';

/** Injection token for the provider services use (in production: the fallback chain). */
export const AI_PROVIDER = Symbol('AI_PROVIDER');

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIRequest {
  messages: AIMessage[];
  /** Upper bound on the reply length, in tokens (F4 4.6). */
  maxTokens: number;
  /** Randomness of the reply: low for the review, so the same CV gets a similar answer. */
  temperature: number;
  /** Ask the provider for a JSON object (the review). Output is still validated with Zod. */
  json?: boolean;
  /** Aborts the call: timeouts, or the client went away. */
  signal: AbortSignal;
  /**
   * `provider:model` of a chain entry to try last, e.g. the one whose reply just failed
   * validation. Only the fallback chain reads it; a single provider ignores it.
   */
  avoidEntry?: string;
}

export interface AIResult {
  text: string;
  meta: AiMeta;
}

/**
 * A chat stream yields text pieces, then exactly one `done` with the call's metadata.
 * `truncated: true` marks a reply cut off by `max_tokens` or a content filter.
 */
export type AIStreamChunk =
  { type: 'token'; text: string } | { type: 'done'; meta: AiMeta; truncated?: true };

/**
 * What the review and chat services depend on. Implementations throw the typed
 * errors from `ai-errors.ts`, so callers never see provider-specific failures.
 */
export interface AIProvider {
  /** One complete reply (the review). */
  generate(request: AIRequest): Promise<AIResult>;
  /** A streamed reply (chat). */
  stream(request: AIRequest): AsyncIterable<AIStreamChunk>;
}
