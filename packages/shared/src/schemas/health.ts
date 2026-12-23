import * as z from 'zod';

/** Response of `GET /api/health` (see docs/design/API.md). */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
