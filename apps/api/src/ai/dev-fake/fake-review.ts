import { LIMITS, type Review } from '@cv-review/shared';

/** A leading bullet sign the review validator ignores: `-`, `•`, `*`, `–`. */
const BULLET_SIGN = /^\s*[-•*–]\s+/;

/** The CV text inside the review prompt's `cv_document` block. */
export function cvTextOf(prompt: string): string {
  return /<cv_document id="[a-z0-9]+">\n([\s\S]*?)\n<\/cv_document/.exec(prompt)?.[1] ?? '';
}

/** Two CV lines to "rewrite": bullet points first, then any long line. Copied exactly. */
function linesToRewrite(cvText: string): string[] {
  const lines = cvText.split('\n').map((line) => line.trim());
  const bullets = lines
    .filter((line) => BULLET_SIGN.test(line))
    .map((line) => line.replace(BULLET_SIGN, ''));
  const long = lines.filter((line) => line.length >= 25);
  return [...bullets, ...long]
    .filter((line, index, all) => line.length > 0 && all.indexOf(line) === index)
    .slice(0, LIMITS.review.bulletsMinCount)
    .map((line) => line.slice(0, LIMITS.review.bulletTextMaxChars));
}

/** A valid review for any CV, so the review validator accepts it like a real reply. */
export function fakeReview(cvText: string): Review {
  const originals = linesToRewrite(cvText);
  // A CV with fewer than two usable lines: its opening words are still copied from it.
  while (originals.length < LIMITS.review.bulletsMinCount)
    originals.push(cvText.slice(0, 100).trim());
  return {
    verdict: 'A scripted review from the fake AI: the structure is clear, the results are missing.',
    strengths: [
      { title: 'Clear structure', detail: 'Sections are easy to find.' },
      { title: 'Relevant skills', detail: 'The skills match the roles in the CV.' },
      { title: 'Concise', detail: 'The CV stays short and readable.' },
    ],
    fixes: [
      { title: 'Add measurable results', detail: 'Give each bullet a number such as [X%].' },
      { title: 'Add a summary', detail: 'Two lines on the role you want.' },
      { title: 'Link your work', detail: 'Point to one project worth reading.' },
    ],
    rewrittenBullets: originals.map((original) => ({
      original,
      improved: `${original}, which improved [result] by [X%]`.slice(
        0,
        LIMITS.review.bulletTextMaxChars,
      ),
      reason: 'Adds a measurable result.',
    })),
    suggestedQuestions: [
      '#slow How can I improve my summary?',
      '#markdown Show me every format',
      '#fail-mid What should I fix first?',
    ],
  };
}
