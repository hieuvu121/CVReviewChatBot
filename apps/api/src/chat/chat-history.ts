import type { ChatMessage } from '@cv-review/shared';

import { estimateTokens } from '../prompt/token-estimate.js';

/**
 * The newest messages that fit in `budgetTokens` (F3 1): old turns drop out first. The
 * result never starts with an assistant message, so the conversation still opens with a
 * question.
 */
export function trimHistory(history: readonly ChatMessage[], budgetTokens: number): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let used = 0;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index]!;
    const cost = estimateTokens(message.content);
    if (used + cost > budgetTokens) break;
    kept.unshift(message);
    used += cost;
  }
  while (kept[0]?.role === 'assistant') kept.shift();
  return kept;
}
