import { MAX_CHAT_REQUEST_TEXT_CHARS } from '@cv-review/shared';

/**
 * Worst case for one text character in a JSON body: a control character is
 * escaped as `\u0001`, 6 bytes. (Other characters take 1–3 bytes in UTF-8.)
 */
const MAX_JSON_BYTES_PER_CHAR = 6;

/** Room for keys, brackets and quotes around the text. */
const JSON_STRUCTURE_BYTES = 16 * 1024;

/**
 * Largest JSON body the API accepts: enough for the largest valid chat
 * request, even in the worst case. Express defaults to 100 kB, which a valid
 * chat request can exceed. Derived from the shared limits, so it follows them.
 */
export const JSON_BODY_LIMIT_BYTES =
  MAX_CHAT_REQUEST_TEXT_CHARS * MAX_JSON_BYTES_PER_CHAR + JSON_STRUCTURE_BYTES;
