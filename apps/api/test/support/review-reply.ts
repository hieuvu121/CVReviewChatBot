/** A review the fake AI can return for SAMPLE_CV_LINES: it passes every check. */
export function buildReviewReply() {
  return {
    verdict: 'Relevant full-stack experience, but the bullets describe tasks, not results.',
    strengths: [
      { title: 'Relevant stack', detail: 'TypeScript, React and NestJS match full-stack roles.' },
      { title: 'Clear structure', detail: 'Experience, skills and education are easy to find.' },
      { title: 'Testing experience', detail: 'Integration tests show care for quality.' },
    ],
    fixes: [
      { title: 'Add measurable results', detail: 'Give each bullet a number: time, users, money.' },
      { title: 'Add a summary', detail: 'Two lines on the role you want and your strengths.' },
      { title: 'Link projects', detail: 'Point to one or two repositories worth reading.' },
    ],
    rewrittenBullets: [
      {
        original: 'Built APIs for the sales system',
        improved: 'Built [X] NestJS REST APIs for the sales system, cutting order time by [X%]',
        reason: 'Names the technology and leaves room for a measurable result.',
      },
      {
        original: 'Maintained the React dashboard used by 40 support agents',
        improved: 'Kept the React dashboard fast and stable for 40 support agents',
        reason: 'Leads with the outcome the agents noticed.',
      },
    ],
    suggestedQuestions: ['Can you write a summary for me?', 'Which numbers could I add?'],
  };
}
