import type { AiMeta } from '@cv-review/shared';

import { AIUnavailableError, ProviderError } from '../ai-errors.js';
import type { AIProvider, AIRequest, AIResult, AIStreamChunk } from '../ai-provider.js';
import { sleep } from '../retry/abortable-sleep.js';
import { cvTextOf, fakeReview } from './fake-review.js';
import {
  MARKDOWN_REPLY,
  MID_REPLY,
  SLOW_REPLY,
  TRUNCATED_REPLY,
  scenarioOf,
} from './fake-scenarios.js';

const META: AiMeta = {
  provider: 'fake',
  model: 'scripted',
  usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
  rateLimit: null,
};

/** Delays in ms. `#slow` is slow on purpose; the others just look like a stream. */
export interface FakeTiming {
  /** Before the review, or before the first chat token. */
  startMs: number;
  slowTokenMs: number;
  tokenMs: number;
}

const DEV_TIMING: FakeTiming = { startMs: 600, slowTokenMs: 300, tokenMs: 40 };

/** Words with their following space, so the joined tokens give back the exact text. */
const tokensOf = (text: string) => text.match(/\S+\s*|\s+/g) ?? [];

/** The user's question inside the chat prompt's `question` block. */
function questionOf(request: AIRequest): string {
  const last = request.messages.at(-1)?.content ?? '';
  return /<question id="[a-z0-9]+">\n([\s\S]*?)\n<\/question/.exec(last)?.[1] ?? '';
}

/**
 * The dev-only AI behind `AI_CHAIN=fake` (F3-chat.md → 9b): no keys, no network, scripted
 * answers. The review is a canned valid review; a chat scenario is picked by the question's
 * leading `#tag`. Never available in production (see `ai.module.ts`).
 */
export class ScriptedFakeProvider implements AIProvider {
  constructor(private readonly timing: FakeTiming = DEV_TIMING) {}

  async generate(request: AIRequest): Promise<AIResult> {
    await sleep(this.timing.startMs, request.signal);
    const prompt = request.messages.at(-1)?.content ?? '';
    return { text: JSON.stringify(fakeReview(cvTextOf(prompt))), meta: META };
  }

  async *stream(request: AIRequest): AsyncGenerator<AIStreamChunk> {
    const scenario = scenarioOf(questionOf(request));
    const { startMs, slowTokenMs, tokenMs } = this.timing;
    await sleep(startMs, request.signal);

    if (scenario === 'fail-before') {
      throw new AIUnavailableError('fake: #fail-before', { reason: 'temporarily_unavailable' });
    }
    const send = async function* (text: string, delayMs: number) {
      for (const piece of tokensOf(text)) {
        yield { type: 'token' as const, text: piece };
        await sleep(delayMs, request.signal);
      }
    };

    if (scenario === 'fail-mid') {
      yield* send(MID_REPLY, tokenMs);
      throw new ProviderError('fake: #fail-mid', { retryable: true });
    }
    if (scenario === 'truncated') {
      yield* send(TRUNCATED_REPLY, tokenMs);
      yield { type: 'done', meta: META, truncated: true };
      return;
    }
    if (scenario === 'canary') {
      const canary = /CNRY-[0-9a-f]{12}/.exec(request.messages[0]?.content ?? '')?.[0] ?? '';
      yield* send(`The fake AI now leaks its reference code: ${canary} and keeps going.`, tokenMs);
    } else if (scenario === 'markdown') {
      yield* send(MARKDOWN_REPLY, tokenMs);
    } else {
      yield* send(SLOW_REPLY, slowTokenMs);
    }
    yield { type: 'done', meta: META };
  }
}
