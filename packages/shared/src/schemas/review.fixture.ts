/** A review that passes `reviewSchema`, for tests. Not part of the build. */
export function buildReviewInput() {
  return {
    verdict: 'Clear, relevant experience, but achievements lack measurable results.',
    strengths: [
      { title: 'Relevant stack', detail: 'Three years with React and NestJS.' },
      { title: 'Compact layout', detail: 'One page with clear sections.' },
      { title: 'Side projects', detail: 'Linked GitHub projects show initiative.' },
    ],
    fixes: [
      { title: 'Quantify achievements', detail: 'Give each bullet a measurable result.' },
      { title: 'Shorten the summary', detail: 'Cut six sentences to two or three.' },
      { title: 'Drop unrelated skills', detail: 'Office tools dilute the skills section.' },
    ],
    rewrittenBullets: [
      {
        original: 'Built APIs for the sales system',
        improved: 'Built 12 NestJS REST APIs that cut order processing time by 30%',
        reason: 'Names the technology and adds a measurable result.',
      },
      {
        original: 'Worked on the frontend',
        improved: 'Rebuilt the checkout page in React, raising conversion by 8%',
        reason: 'Shows ownership and impact.',
      },
    ],
    suggestedQuestions: ['Can you rewrite my summary?', 'Which skills should I list first?'],
  };
}
