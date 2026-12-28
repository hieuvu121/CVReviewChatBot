import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ReplyMarkdown } from '../ReplyMarkdown';
import { safeUrl } from '../safe-url';

function show(text: string) {
  return render(<ReplyMarkdown text={text} />).container;
}

describe('ReplyMarkdown', () => {
  it('renders lists, bold, code and quotes', () => {
    const container = show(
      '- **First** point\n- Second point\n\n`inline`\n\n```\nconst x = 1;\n```\n\n> quoted',
    );

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('First').tagName).toBe('STRONG');
    expect(container.querySelector('pre code')).toHaveTextContent('const x = 1;');
    expect(container.querySelector('blockquote')).toHaveTextContent('quoted');
  });

  it('never renders raw HTML from the reply', () => {
    const container = show('Hi <script>alert(1)</script><b>bold tag</b> <iframe src="x"></iframe>');

    expect(container.querySelector('script, b, iframe')).toBeNull();
    expect(container).toHaveTextContent('Hi');
  });

  it('shows an image as text and never loads it', () => {
    const container = show('![tracking image](https://example.com/pixel.png?cv=secret)');

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('[image: tracking image]')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('pixel.png');
  });

  it('opens a web link in a new tab and shows its real URL', () => {
    show('Read [this guide](https://example.com/guide).');

    const link = screen.getByRole('link', { name: 'this guide' });
    expect(link).toHaveAttribute('href', 'https://example.com/guide');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow');
    expect(screen.getByText('(https://example.com/guide)')).toBeInTheDocument();
  });

  it('turns a javascript: or relative link into plain text', () => {
    show('[dangerous](javascript:alert(1)) and [relative](/admin)');

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('dangerous')).toBeInTheDocument();
    expect(screen.getByText('relative')).toBeInTheDocument();
  });

  it('shows headings as bold lines, not page headings', () => {
    show('## A heading');

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('A heading').tagName).toBe('STRONG');
  });
});

describe('safeUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com'],
    ['http://example.com', 'http://example.com'],
    ['mailto:alex@example.com', 'mailto:alex@example.com'],
    ['javascript:alert(1)', undefined],
    ['data:text/html,hi', undefined],
    ['/relative', undefined],
  ])('keeps %s as %s', (url, expected) => {
    expect(
      safeUrl(url, 'href', { type: 'element', tagName: 'a', properties: {}, children: [] }),
    ).toBe(expected);
  });

  it('never keeps an image source', () => {
    expect(
      safeUrl('https://example.com/a.png', 'src', {
        type: 'element',
        tagName: 'img',
        properties: {},
        children: [],
      }),
    ).toBeUndefined();
  });
});
