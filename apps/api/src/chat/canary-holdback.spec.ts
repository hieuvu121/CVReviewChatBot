import { describe, expect, it } from 'vitest';

import { CanaryHoldback } from './canary-holdback.js';

const CANARY = 'CNRY-0123456789ab';

/** Pushes every token, then flushes; returns what was sent and whether it leaked. */
function run(tokens: string[]): { sent: string; leaked: boolean } {
  const holdback = new CanaryHoldback(CANARY);
  let sent = '';
  for (const token of tokens) {
    const step = holdback.push(token);
    if (step.leaked) return { sent, leaked: true };
    sent += step.text;
  }
  const rest = holdback.flush();
  return rest.leaked ? { sent, leaked: true } : { sent: sent + rest.text, leaked: false };
}

/** Splits text into pieces of `size` characters. */
const pieces = (text: string, size: number) => text.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g'))!;

describe('CanaryHoldback', () => {
  it('passes a normal reply through unchanged', () => {
    const reply = 'Start with measurable results in each bullet point, then add a summary.';

    expect(run(pieces(reply, 3))).toEqual({ sent: reply, leaked: false });
    expect(run([reply])).toEqual({ sent: reply, leaked: false });
  });

  it('holds back only the last characters until the reply ends', () => {
    const holdback = new CanaryHoldback(CANARY);

    expect(holdback.push('x'.repeat(20)).text).toBe('x'.repeat(4));
    expect(holdback.flush().text).toBe('x'.repeat(16));
  });

  it.each([
    ['in one token', [`My code is ${CANARY} ok`]],
    ['split over 2 tokens', ['My code is CNRY-0123', '456789ab ok']],
    ['split over many tokens', pieces(`My code is ${CANARY} ok`, 2)],
    ['in lower case', [`my code is ${CANARY.toLowerCase()}`]],
    ['at the very end', ['Sure: ', CANARY]],
  ])('catches the canary %s and never sends it', (_name, tokens) => {
    const result = run(tokens);

    expect(result.leaked).toBe(true);
    expect(result.sent.toLowerCase()).not.toContain('cnry-0123456789ab');
    expect(result.sent).not.toContain('CNRY-0123456789ab');
  });

  it('sends the text before a leak only when it is far enough from the canary', () => {
    const result = run(['A long safe opening sentence. ', `Then ${CANARY}`]);

    expect(result.leaked).toBe(true);
    expect(result.sent).toBe('A long safe op');
  });
});
