/**
 * Size limits shared by the API and the web app (docs/design/API.md →
 * "Rules for every endpoint"). The chat numbers are first guesses, to be
 * confirmed in the F3 feature design.
 */
export const LIMITS = {
  /** Longest CV text sent to the AI; longer text is cut and marked `truncated`. */
  cvTextMaxChars: 12_000,
  /** Longest follow-up question a user can send. */
  questionMaxChars: 1_000,
  /** Longest single message accepted in the chat history. */
  historyMessageMaxChars: 4_000,
  /** Most chat messages (user + assistant) accepted in one request: 10 turns. */
  historyMaxMessages: 20,
} as const;
