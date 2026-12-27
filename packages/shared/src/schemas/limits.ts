/**
 * Size limits shared by the API and the web app (docs/design/API.md →
 * "Rules for every endpoint").
 *
 * The chat numbers are first guesses. Every user shares the same free AI token
 * quota, so they are expected to go down once real usage is measured; settle
 * them in the F3 feature design.
 */
export const LIMITS = {
  /** Largest CV upload; Vercel Hobby rejects bodies over 4.5 MB before the API runs. */
  cvFileMaxBytes: 4 * 1024 * 1024,
  /** Longest CV text sent to the AI; longer text is cut and marked `truncated`. */
  cvTextMaxChars: 12_000,
  /** Longest follow-up question a user can send. */
  questionMaxChars: 1_000,
  /** Longest single message accepted in the chat history. */
  historyMessageMaxChars: 4_000,
  /** Most chat messages (user + assistant) accepted in one request: 10 turns. */
  historyMaxMessages: 20,
  review: {
    verdictMaxChars: 400,
    pointTitleMaxChars: 60,
    pointDetailMaxChars: 200,
    /** Points per list (strengths, fixes). */
    pointsCount: 3,
    bulletTextMaxChars: 300,
    bulletReasonMaxChars: 200,
    bulletsMinCount: 2,
    bulletsMaxCount: 3,
    suggestedQuestionMaxChars: 80,
    suggestedQuestionsMaxCount: 3,
  },
} as const;

const { review } = LIMITS;

/** Most text characters a valid review can hold. */
export const MAX_REVIEW_TEXT_CHARS =
  review.verdictMaxChars +
  2 * review.pointsCount * (review.pointTitleMaxChars + review.pointDetailMaxChars) +
  review.bulletsMaxCount * (2 * review.bulletTextMaxChars + review.bulletReasonMaxChars) +
  review.suggestedQuestionsMaxCount * review.suggestedQuestionMaxChars;

/** Most text characters a valid `POST /api/chat` request can hold (the largest request). */
export const MAX_CHAT_REQUEST_TEXT_CHARS =
  LIMITS.cvTextMaxChars +
  MAX_REVIEW_TEXT_CHARS +
  LIMITS.historyMaxMessages * LIMITS.historyMessageMaxChars +
  LIMITS.questionMaxChars;
