import { describe, expect, it } from 'vitest';

import { SAMPLE_CV_LINES } from '../../test/support/sample-cv.js';
import { inventedTerms } from './fact-check.js';

const CV = SAMPLE_CV_LINES.join('\n');

describe('inventedTerms', () => {
  it('finds a technology the CV never mentions (errors.md 1.1)', () => {
    expect(inventedTerms('Wrote integration tests for the billing service using Jest', CV)).toEqual(
      ['Jest'],
    );
  });

  it('finds numbers the CV does not contain', () => {
    expect(
      inventedTerms('Built 12 APIs for the sales system, cutting order time by 30%', CV),
    ).toEqual(['12', '30%']);
  });

  it('accepts names and numbers taken from the CV, in any case', () => {
    expect(
      inventedTerms(
        'Kept the React dashboard fast for 40 support agents with nestjs and Docker',
        CV,
      ),
    ).toEqual([]);
  });

  it('accepts placeholders and generic terms', () => {
    expect(
      inventedTerms(
        'Built [X] NestJS REST APIs for the sales system, cutting order time by [X%]',
        CV,
      ),
    ).toEqual([]);
    // Seen live with Gemini and Groq (step 8.2): a style of API and a practice, not tools.
    expect(
      inventedTerms('Designed RESTful APIs and a CI/CD pipeline for the sales system', CV),
    ).toEqual([]);
  });

  it('does not count the capital that starts a sentence', () => {
    expect(
      inventedTerms('Built APIs for the sales system. Reduced errors for support agents', CV),
    ).toEqual([]);
  });

  it('catches names with inner capitals or symbols, and employers', () => {
    expect(inventedTerms('Migrated GraphQL APIs to Node.js at Google', CV)).toEqual([
      'GraphQL',
      'Node.js',
      'Google',
    ]);
  });
});
