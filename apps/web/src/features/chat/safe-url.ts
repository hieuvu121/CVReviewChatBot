import type { UrlTransform } from 'react-markdown';

const SAFE_PROTOCOLS = ['http:', 'https:', 'mailto:'];

/**
 * The URL filter for replies (F3-chat.md → 8): only web and email links are kept. An image
 * URL is never kept, so a reply can never make the browser load one.
 */
export const safeUrl: UrlTransform = (url, key) => {
  if (key !== 'href') return undefined;
  try {
    return SAFE_PROTOCOLS.includes(new URL(url).protocol) ? url : undefined;
  } catch {
    // Relative or malformed: not a link the user can trust.
    return undefined;
  }
};
