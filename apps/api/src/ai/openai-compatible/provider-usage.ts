import type { Usage } from '@cv-review/shared';
import * as z from 'zod';

/** OpenAI-style token usage, as sent in a completion or a stream chunk. Extra fields are ignored. */
export const providerUsageSchema = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
  total_tokens: z.number().int().nonnegative(),
});

export function toUsage(usage: z.infer<typeof providerUsageSchema>): Usage {
  return {
    inputTokens: usage.prompt_tokens,
    outputTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
  };
}

/** The provider stopped before the reply was complete: `max_tokens` reached, or filtered. */
export function isCutOff(finishReason: string | null | undefined): boolean {
  return finishReason === 'length' || finishReason === 'content_filter';
}
