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

  describe('does not flag a name or number the CV has in another form (live false positives)', () => {
    /** How PDF text often looks: a ligature, accents, a spaced percent, no thousands separator. */
    const PDF_CV = [
      'Alex Example - Software Engineer',
      'Skills: TypeScript, React, Docker, AWS',
      'Example Software (2022 - 2024)',
      '- Built a dashboard with React for 1000 users',
      '- Certiﬁed AWS Cloud Practitioner',
      '- Improved API response time by 30 %',
      '- Worked in the Hà Nội office',
    ].join('\n');

    it.each([
      ['a hyphenated form', 'Built a React-based dashboard for [X] users'],
      ['two names joined by a slash', 'Built a TypeScript/React dashboard for 1000 users'],
      ['a possessive', "Improved Example Software's checkout APIs"],
      ['a thousands separator', 'Built a dashboard for 1,000 users'],
      ['a percent without the space', 'Improved API response time by 30%'],
      ['a ligature in the PDF text', 'Earned the AWS Certified Cloud Practitioner badge'],
      ['a capital after a dash', 'Built a dashboard — Reduced load time by [X%]'],
      ['a place written without accents or spaces', 'Led work in the Hanoi office'],
    ])('%s', (_label, improved) => {
      expect(inventedTerms(improved, PDF_CV)).toEqual([]);
    });

    it('still finds an invented name inside a hyphenated or joined word', () => {
      expect(inventedTerms('Built Jest-based tests and a Vue/React app', PDF_CV)).toEqual([
        'Jest',
        'Vue',
      ]);
    });

    it('still flags a word only derived from a CV name', () => {
      expect(inventedTerms('Shipped Dockerized services', PDF_CV)).toEqual(['Dockerized']);
    });
  });
});
