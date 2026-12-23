import * as z from 'zod';

/** Token usage reported by the provider for one call (docs/design/API.md → "Usage"). */
export const usageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
});

/** Rate-limit snapshot from provider headers; Groq sends it, Gemini does not. */
export const rateLimitSchema = z.object({
  remainingRequests: z.number().int().nonnegative().optional(),
  remainingTokens: z.number().int().nonnegative().optional(),
  resetRequestsAt: z.iso.datetime().optional(),
  resetTokensAt: z.iso.datetime().optional(),
});

export type Usage = z.infer<typeof usageSchema>;
export type RateLimit = z.infer<typeof rateLimitSchema>;
