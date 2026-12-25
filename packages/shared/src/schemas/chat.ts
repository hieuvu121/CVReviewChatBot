import * as z from 'zod';

import { apiErrorSchema } from './error.js';
import { LIMITS } from './limits.js';
import { aiMetaSchema, reviewSchema } from './review.js';

/**
 * `POST /api/chat` (docs/design/API.md). History accepts only `user` and
 * `assistant` roles: the client can never send a `system` message.
 */
export const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(LIMITS.historyMessageMaxChars),
});

export const chatRequestSchema = z.object({
  cvText: z.string().trim().min(1).max(LIMITS.cvTextMaxChars),
  review: reviewSchema,
  history: z.array(chatMessageSchema).max(LIMITS.historyMaxMessages),
  question: z.string().trim().min(1).max(LIMITS.questionMaxChars),
});

/** Events of the chat stream: `token`* then exactly one `done` or one `error`. */
export const chatTokenEventSchema = z.object({ text: z.string() });
/** `truncated: true` only when the reply was cut off (max tokens or a content filter). */
export const chatDoneEventSchema = aiMetaSchema.extend({ truncated: z.literal(true).optional() });

export const chatStreamEventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('token'), data: chatTokenEventSchema }),
  z.object({ event: z.literal('done'), data: chatDoneEventSchema }),
  z.object({ event: z.literal('error'), data: apiErrorSchema }),
]);

export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatTokenEvent = z.infer<typeof chatTokenEventSchema>;
export type ChatDoneEvent = z.infer<typeof chatDoneEventSchema>;
export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>;
