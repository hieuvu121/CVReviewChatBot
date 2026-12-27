import { type AIError, ProviderConfigError, ProviderError } from '../ai-errors.js';
import { classifyRateLimit } from './rate-limit-error.js';

/** Error bodies are small; anything longer is cut, so a bad provider cannot hold memory. */
export const MAX_ERROR_BODY_BYTES = 16 * 1024;

/** A 400 that says the model is gone needs a config change, not a retry (F4 2). */
const RETIRED_MODEL =
  /decommissioned|deprecated|no longer supported|model_not_found|does not exist/i;

/**
 * Reads at most MAX_ERROR_BODY_BYTES of an error body. The read runs under the request's
 * signal (fetch ties the body to it). If reading fails, returns '' so the error is still
 * mapped by status; an abort is then reported by the caller, which checks its signals.
 */
export async function readErrorBody(response: Response): Promise<string> {
  if (!response.body) {
    return '';
  }
  // Fetch bodies are byte streams; the DOM typings leave the chunk type open.
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < MAX_ERROR_BODY_BYTES) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      chunks.push(value);
      size += value.byteLength;
    }
    if (size >= MAX_ERROR_BODY_BYTES) {
      await reader.cancel();
    }
  } catch {
    return '';
  }
  return Buffer.concat(chunks).subarray(0, MAX_ERROR_BODY_BYTES).toString('utf8');
}

/** Maps a non-2xx response to a typed error (F4 2 and 4.2). Messages hold no body text. */
export function toHttpError(
  status: number,
  headers: Headers,
  bodyText: string,
  source: string,
  now: Date,
): AIError {
  const label = `${source} answered HTTP ${status}`;
  if (status === 429) {
    return classifyRateLimit(headers, parseJson(bodyText), source, now);
  }
  if (status === 401 || status === 403 || status === 404) {
    return new ProviderConfigError(`${label}: check the key, model or base URL`);
  }
  if (status === 400 && RETIRED_MODEL.test(bodyText)) {
    return new ProviderConfigError(`${label}: model retired or not found`);
  }
  if (status === 408 || status >= 500) {
    return new ProviderError(label, { retryable: true });
  }
  return new ProviderError(label, { retryable: false });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // Not JSON (or cut at the size cap): classify by headers alone.
    return undefined;
  }
}
