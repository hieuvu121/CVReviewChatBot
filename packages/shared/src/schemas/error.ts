import * as z from 'zod';

/**
 * Every error type the API can return, with its HTTP status and whether
 * the client may retry. Source of truth: docs/design/API.md → "Error format".
 */
export const ERROR_TYPES = {
  invalid_input: { httpStatus: 400, retryable: false },
  unsupported_file: { httpStatus: 415, retryable: false },
  file_too_large: { httpStatus: 413, retryable: false },
  pdf_unreadable: { httpStatus: 422, retryable: false },
  pdf_no_text: { httpStatus: 422, retryable: false },
  cv_too_short: { httpStatus: 422, retryable: false },
  /** The AI found instructions aimed at it inside the CV, so it did not review it. */
  cv_unsafe: { httpStatus: 422, retryable: false },
  /** The AI judged the document not a CV, so it did not review it. */
  not_a_cv: { httpStatus: 422, retryable: false },
  rate_limited: { httpStatus: 429, retryable: true },
  ai_unavailable: { httpStatus: 503, retryable: true },
  ai_invalid_output: { httpStatus: 502, retryable: true },
  internal: { httpStatus: 500, retryable: true },
} as const satisfies Record<string, { httpStatus: number; retryable: boolean }>;

export type ErrorType = keyof typeof ERROR_TYPES;

export const errorTypeSchema = z.enum(Object.keys(ERROR_TYPES) as [ErrorType, ...ErrorType[]]);

/** Why every AI provider failed; only set on `ai_unavailable`. */
export const aiUnavailableReasonSchema = z.enum(['quota_exhausted', 'temporarily_unavailable']);

/** The error object itself; also the `data` of an `error` event in a stream. */
export const apiErrorSchema = z.object({
  type: errorTypeSchema,
  message: z.string().min(1),
  retryable: z.boolean(),
  retryAfter: z.number().int().nonnegative().optional(),
  reason: aiUnavailableReasonSchema.optional(),
});

/** Body of every JSON error response. */
export const errorResponseSchema = z.object({
  error: apiErrorSchema,
});

export type AiUnavailableReason = z.infer<typeof aiUnavailableReasonSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
