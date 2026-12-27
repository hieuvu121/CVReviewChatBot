import type { ReviewResponse } from '@cv-review/shared';

export const SAMPLE_REVIEW: ReviewResponse = {
  review: {
    verdict: 'Relevant experience, but the bullets describe tasks, not results.',
    strengths: [
      { title: 'Relevant stack', detail: 'TypeScript, React and NestJS.' },
      { title: 'Clear structure', detail: 'Sections are easy to find.' },
      { title: 'Testing experience', detail: 'Integration tests show care.' },
    ],
    fixes: [
      { title: 'Add measurable results', detail: 'Give each bullet a number.' },
      { title: 'Add a summary', detail: 'Two lines on the role you want.' },
      { title: 'Link projects', detail: 'Point to one or two repositories.' },
    ],
    rewrittenBullets: [
      {
        original: 'Built APIs for the sales system',
        improved: 'Built 12 NestJS REST APIs that cut order time by [X%]',
        reason: 'Names the technology and adds a result.',
      },
      {
        original: 'Maintained the React dashboard',
        improved: 'Kept the React dashboard fast for 40 support agents',
        reason: 'Leads with the outcome.',
      },
    ],
    suggestedQuestions: ['Can you write a summary for me?'],
  },
  meta: { provider: 'gemini', model: 'gemini-3.5-flash-lite', usage: null, rateLimit: null },
};
