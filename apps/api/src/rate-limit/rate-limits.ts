import { FixedWindowLimiter } from './fixed-window-limiter.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const PER_MINUTE_MESSAGE = 'Too many requests. Please wait a minute and try again.';
const PER_DAY_MESSAGE = "You have reached today's limit for this app. Please come back tomorrow.";

/** F4 4.5: the review and the chat share one bucket, because both spend the AI quota. */
export const AI_LIMITS = [
  { ms: MINUTE_MS, limit: 5, message: PER_MINUTE_MESSAGE },
  { ms: DAY_MS, limit: 40, message: PER_DAY_MESSAGE },
] as const;

/** F4 4.5: no AI, but protects the CPU from repeated large PDFs. */
export const UPLOAD_LIMITS = [{ ms: MINUTE_MS, limit: 10, message: PER_MINUTE_MESSAGE }] as const;

export const AI_LIMITER = Symbol('AI_LIMITER');
export const UPLOAD_LIMITER = Symbol('UPLOAD_LIMITER');

export const newAiLimiter = () => new FixedWindowLimiter(AI_LIMITS);
export const newUploadLimiter = () => new FixedWindowLimiter(UPLOAD_LIMITS);
