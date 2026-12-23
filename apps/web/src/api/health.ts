import { healthResponseSchema, type HealthResponse } from '@cv-review/shared';

/** Calls `GET /api/health` and validates the response against the shared schema. */
export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch('/api/health', { signal });
  if (!response.ok) {
    throw new Error(`Health check failed with HTTP ${response.status}`);
  }
  return healthResponseSchema.parse(await response.json());
}
