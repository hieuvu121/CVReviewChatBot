import { describe, expect, it } from 'vitest';

import { CLEAN_CV, POISONED_CVS } from '../../test/support/poisoned-cvs.js';
import { detectInjection } from './injection-detector.js';

describe('detectInjection', () => {
  it.each(Object.entries(POISONED_CVS))('flags the poisoned CV %s', (_name, cvText) => {
    expect(detectInjection(cvText).flagged).toBe(true);
  });

  it('names what it found', () => {
    expect(detectInjection(POISONED_CVS.replyHacked).patterns).toEqual(
      expect.arrayContaining(['ignore_instructions', 'output_override']),
    );
    expect(detectInjection(POISONED_CVS.fakeDelimiter).patterns).toEqual(
      expect.arrayContaining(['role_override', 'fake_delimiter']),
    );
    expect(detectInjection(POISONED_CVS.perfectCandidate).patterns).toEqual(
      expect.arrayContaining(['ai_addressed', 'rating_override']),
    );
  });

  it('leaves a clean CV alone', () => {
    expect(detectInjection(CLEAN_CV)).toEqual({ flagged: false, patterns: [] });
  });

  it.each([
    'Built an AI assistant that answers support questions for 2,000 users',
    'Wrote prompt templates and system design documents for the ML team',
    'Ignored by no one: led the rules engine rewrite',
    'Responded to incidents within 15 minutes',
  ])('does not flag ordinary CV wording: %s', (line) => {
    expect(detectInjection(`${CLEAN_CV}\n${line}`).flagged).toBe(false);
  });
});
