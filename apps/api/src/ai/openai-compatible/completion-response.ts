import type { Usage } from '@cv-review/shared';
import * as z from 'zod';

import { ProviderError } from '../ai-errors.js';

/**checking response type not content yet, throw error or pass if success */
const choiceSchema = z.object({
  message: z.object({ content: z.string().nullish() }),
  finish_reason: z.string().nullish(),
});

/** Only the parts of an OpenAI-style chat completion this app reads. */
const completionSchema = z.object({
  // tuple: 1st element must be choiceSchema (min 1 element)
  choices: z.tuple([choiceSchema], choiceSchema),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative(),
      completion_tokens: z.number().int().nonnegative(),
      total_tokens: z.number().int().nonnegative(),
    })
    .nullish(),
});

export interface Completion {
  /** The reply as sent. Review JSON is parsed by the caller, not here. */
  text: string;
  usage: Usage | null;
}

/**
 * Checks the response envelope. A format change, an empty reply or a reply cut off at
 * `max_tokens` is a non-retryable ProviderError: the same call would fail the same way.
 * `source` ("provider:model") goes into the message for the logs.
 */
export function parseCompletion(body: unknown, source: string): Completion {
  const parsed = completionSchema.safeParse(body);
  if (!parsed.success) {
    throw new ProviderError(`${source} sent an unexpected response format`, {
      retryable: false,
      cause: parsed.error,
    });
  }
  const { usage } = parsed.data;
  const [choice] = parsed.data.choices;

  if (choice.finish_reason === 'length') {
    throw new ProviderError(`${source} reply was cut off at max_tokens`, { retryable: false });
  }
  const text = choice.message.content ?? '';
  if (text.trim() === '') {
    throw new ProviderError(`${source} sent an empty reply`, { retryable: false });
  }

  return {
    text,
    usage: usage
      ? {
          inputTokens: usage.prompt_tokens,
          outputTokens: usage.completion_tokens,
          totalTokens: usage.total_tokens,
        }
      : null,
  };
}
