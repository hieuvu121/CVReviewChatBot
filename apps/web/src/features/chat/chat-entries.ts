import {
  type ChatMessage,
  LIMITS,
  type Usage,
  apiErrorSchema,
  usageSchema,
} from '@cv-review/shared';
import * as z from 'zod';

/** docs/design/features/F3-chat.md → 6. */
export const assistantStatusSchema = z.enum([
  'streaming',
  'complete',
  'truncated',
  'stopped',
  'interrupted',
  'failed',
]);

export const chatEntrySchema = z.discriminatedUnion('role', [
  z.object({ id: z.string(), role: z.literal('user'), content: z.string() }),
  z.object({
    id: z.string(),
    role: z.literal('assistant'),
    content: z.string(),
    status: assistantStatusSchema,
    error: apiErrorSchema.optional(),
  }),
]);

/** What the chat keeps in `sessionStorage`: the conversation and the tokens it used. */
export const storedChatSchema = z.object({
  entries: z.array(chatEntrySchema),
  usage: usageSchema,
});

export type AssistantStatus = z.infer<typeof assistantStatusSchema>;
export type ChatEntry = z.infer<typeof chatEntrySchema>;
export type AssistantEntry = Extract<ChatEntry, { role: 'assistant' }>;
export type StoredChat = z.infer<typeof storedChatSchema>;

export const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

/** Replies the AI may see again: finished, cut off, or stopped on purpose. */
const SENT_STATUSES: readonly AssistantStatus[] = ['complete', 'truncated', 'stopped'];

/**
 * The history for a new question (F3-chat.md → 6): every question, and the replies in
 * SENT_STATUSES. Never `failed` (no text) or `interrupted` (possibly broken). Only the last
 * messages are sent, each cut to the API's length limit, so a long chat never fails validation.
 */
export function historyFor(entries: readonly ChatEntry[]): ChatMessage[] {
  const messages: ChatMessage[] = entries
    .filter(
      (entry) =>
        entry.role === 'user' ||
        (SENT_STATUSES.includes(entry.status) && entry.content.trim() !== ''),
    )
    .map((entry) => ({
      role: entry.role,
      content: entry.content.slice(0, LIMITS.historyMessageMaxChars),
    }));
  return messages.slice(-LIMITS.historyMaxMessages);
}

/** After a refresh, a reply that was still streaming can never finish: it was interrupted. */
export function restoreEntries(entries: readonly ChatEntry[]): ChatEntry[] {
  return entries.map((entry) =>
    entry.role === 'assistant' && entry.status === 'streaming'
      ? { ...entry, status: 'interrupted' }
      : entry,
  );
}

export function addUsage(total: Usage, usage: Usage | null): Usage {
  if (!usage) return total;
  return {
    inputTokens: total.inputTokens + usage.inputTokens,
    outputTokens: total.outputTokens + usage.outputTokens,
    totalTokens: total.totalTokens + usage.totalTokens,
  };
}
