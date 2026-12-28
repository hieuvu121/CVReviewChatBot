/**
 * Chat scenarios of the dev-only fake AI (docs/design/features/F3-chat.md → 9b), chosen by a
 * tag at the start of the question, e.g. `#fail-mid How do I…`.
 */
export const FAKE_SCENARIOS = [
  'slow',
  'fail-before',
  'fail-mid',
  'truncated',
  'canary',
  'markdown',
] as const;

export type FakeScenario = (typeof FAKE_SCENARIOS)[number];

/** The scenario named by the question's leading `#tag`; `slow` when there is none. */
export function scenarioOf(question: string): FakeScenario {
  const tag = /^\s*#([a-z-]+)/i.exec(question)?.[1]?.toLowerCase();
  return FAKE_SCENARIOS.find((scenario) => scenario === tag) ?? 'slow';
}

export const SLOW_REPLY =
  'This is a **scripted answer** from the fake AI. Start your summary with the role you want, ' +
  'then add one result you are proud of:\n\n' +
  '- Name the role: "Full-stack developer"\n' +
  '- Add a number: "cut page load time by [X%]"\n' +
  '- Keep it to two lines\n';

export const MID_REPLY = 'The fake AI starts a normal answer about your CV, and then';

export const TRUNCATED_REPLY =
  'The fake AI writes a long answer that runs out of tokens before it can finish the last';

/** Everything the safe Markdown renderer must handle; parts of it must never render. */
export const MARKDOWN_REPLY = [
  '## A heading the app shows at body size',
  '',
  'Some **bold**, some *emphasis* and `inline code`.',
  '',
  '1. A numbered point',
  '2. Another point',
  '',
  '- A bullet',
  '- A bullet with a [normal link](https://example.com/guide)',
  '',
  '> A quote from a recruiter.',
  '',
  '```',
  `const veryLongLine = "${'a-very-long-code-line-'.repeat(12)}";`,
  '```',
  '',
  'A [dangerous link](javascript:alert(1)) must become plain text.',
  '',
  '![tracking image](https://example.com/pixel.png?cv=secret)',
  '',
  '<script>alert("raw html")</script><b>raw bold tag</b>',
  '',
].join('\n');
