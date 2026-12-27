import type { Usage } from '@cv-review/shared';
import * as z from 'zod';

import { ProviderError } from '../ai-errors.js';
import { providerUsageSchema, toUsage } from './provider-usage.js';

/**
 * Only the parts of an OpenAI-style stream chunk this app reads. `choices` may be empty
 * (Groq's final usage chunk). Reasoning fields (`delta.reasoning`, …) are not read, so
 * reasoning text can never reach the user.
 */
const streamChunkSchema = z.object({
  choices: z.array(
    z.object({
      delta: z.object({ content: z.string().nullish() }).nullish(),
      finish_reason: z.string().nullish(),
    }),
  ),
  usage: providerUsageSchema.nullish(),
});

/** Some providers report a failure inside the stream instead of with an HTTP status. */
const streamErrorSchema = z.object({ error: z.unknown().refine((error) => error != null) });

export interface StreamChunk {
  /** Reply text in this chunk; '' for reasoning-only, role-only or usage-only chunks. */
  text: string;
  finishReason?: string;
  /** Running total so far; the last one seen is the call's usage. */
  usage?: Usage;
}

/** Parses one `data:` payload. Messages hold no payload text: they go to the logs. */
export function parseStreamChunk(data: string, source: string): StreamChunk {
  const json = parseJson(data, source);

  if (streamErrorSchema.safeParse(json).success) {
    throw new ProviderError(`${source} reported an error inside the stream`, { retryable: true });
  }
  const parsed = streamChunkSchema.safeParse(json);
  if (!parsed.success) {
    throw new ProviderError(`${source} sent a stream chunk in an unexpected format`, {
      retryable: false,
      cause: parsed.error,
    });
  }

  const [choice] = parsed.data.choices;
  const { usage } = parsed.data;
  return {
    text: choice?.delta?.content ?? '',
    finishReason: choice?.finish_reason ?? undefined,
    usage: usage ? toUsage(usage) : undefined,
  };
}

function parseJson(data: string, source: string): unknown {
  try {
    return JSON.parse(data) as unknown;
  } catch {
    // The payload is left out of the error on purpose: it may hold reply text.
    throw new ProviderError(`${source} sent a stream chunk that is not JSON`, {
      retryable: false,
    });
  }
}
