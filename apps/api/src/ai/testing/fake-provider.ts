import type { AiMeta } from '@cv-review/shared';

import type { AIProvider, AIRequest, AIResult, AIStreamChunk } from '../ai-provider.js';

/** What the fake does on one call. Each call uses the next step, in order. */
export type FakeStep =
  /** Succeed. `generate` returns the tokens joined; `stream` yields them one by one. */
  | { kind: 'reply'; tokens: string[] }
  /** Throw before any token. */
  | { kind: 'fail'; error: Error }
  /** `stream` only: yield some tokens, then throw. */
  | { kind: 'failMidStream'; tokens: string[]; error: Error }
  /** Never answer; reject with the signal's reason once it aborts (timeout tests). */
  | { kind: 'hang' };

/**
 * A scripted AIProvider for tests: no keys, no network.
 * Example: `new FakeProvider([{ kind: 'fail', error: rateLimit }, { kind: 'reply', tokens: ['Hi'] }])`.
 */
export class FakeProvider implements AIProvider {
  /** Every request received, for assertions. */
  readonly requests: AIRequest[] = [];
  readonly meta: AiMeta;
  private readonly steps: FakeStep[];

  constructor(steps: FakeStep[], options: { provider?: string; model?: string } = {}) {
    this.steps = [...steps];
    this.meta = {
      provider: options.provider ?? 'fake',
      model: options.model ?? 'fake-model',
      usage: null,
      rateLimit: null,
    };
  }

  async generate(request: AIRequest): Promise<AIResult> {
    const step = this.nextStep(request);
    if (step.kind === 'failMidStream') {
      throw new Error('FakeProvider: failMidStream is only for stream()');
    }
    if (step.kind === 'fail') {
      throw step.error;
    }
    if (step.kind === 'hang') {
      return waitForAbort(request.signal);
    }
    return { text: step.tokens.join(''), meta: this.meta };
  }

  async *stream(request: AIRequest): AsyncIterable<AIStreamChunk> {
    const step = this.nextStep(request);
    if (step.kind === 'fail') {
      throw step.error;
    }
    if (step.kind === 'hang') {
      return await waitForAbort(request.signal);
    }
    for (const text of step.tokens) {
      yield { type: 'token', text };
    }
    if (step.kind === 'failMidStream') {
      throw step.error;
    }
    yield { type: 'done', meta: this.meta };
  }

  private nextStep(request: AIRequest): FakeStep {
    this.requests.push(request);
    const step = this.steps.shift();
    if (!step) {
      throw new Error('FakeProvider: no scripted step left for this call');
    }
    return step;
  }
}

function waitForAbort(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const rejectWithReason = (): void => {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'));
    };
    if (signal.aborted) {
      rejectWithReason();
      return;
    }
    signal.addEventListener('abort', rejectWithReason, { once: true });
  });
}
