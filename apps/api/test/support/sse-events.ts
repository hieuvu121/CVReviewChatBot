import { type ChatStreamEvent, chatStreamEventSchema } from '@cv-review/shared';

/** Parses a whole SSE body into validated chat events (tests only; the web app has its own parser). */
export function parseChatEvents(body: string): ChatStreamEvent[] {
  return body
    .split('\n\n')
    .filter((block) => block.trim() !== '')
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1];
      const data: unknown = JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? 'null');
      return chatStreamEventSchema.parse({ event, data });
    });
}
