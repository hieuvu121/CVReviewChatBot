import type { ReactNode } from 'react';
import Markdown, { type Components } from 'react-markdown';

import { safeUrl } from './safe-url';

/**
 * What a reply may use (F3-chat.md → 8; react-markdown 10.1.0). Anything else, such as a
 * table, is unwrapped to its text. Raw HTML in the reply is skipped entirely.
 */
const ALLOWED_ELEMENTS = [
  'p',
  'br',
  'hr',
  'em',
  'strong',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
  'img',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
];

/** The visible text of a link, when it is plain text. */
function plainText(children: ReactNode): string | undefined {
  return typeof children === 'string' ? children : undefined;
}

/** A heading in a chat reply is just a bold line: replies should not change the page outline. */
const Heading = ({ children }: { children?: ReactNode }) => (
  <p>
    <strong>{children}</strong>
  </p>
);

const COMPONENTS: Components = {
  a: ({ href, children }) => {
    if (!href) return <span>{children}</span>;
    const showUrl = plainText(children) !== href;
    return (
      <>
        <a href={href} target="_blank" rel="noopener noreferrer nofollow">
          {children}
        </a>
        {showUrl && <span className="markdown__url"> ({href})</span>}
      </>
    );
  },
  img: ({ alt }) => <span className="markdown__image">[image: {alt || 'no description'}]</span>,
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
};

/**
 * A reply rendered as safe Markdown: React elements only (never `dangerouslySetInnerHTML`),
 * no raw HTML, no images, links only to http(s) and mailto with their real URL shown
 * (DECISIONS → prompt-injection layer 6: no image-URL data exfiltration).
 */
export function ReplyMarkdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown
        skipHtml
        allowedElements={ALLOWED_ELEMENTS}
        unwrapDisallowed
        urlTransform={safeUrl}
        components={COMPONENTS}
      >
        {text}
      </Markdown>
    </div>
  );
}
