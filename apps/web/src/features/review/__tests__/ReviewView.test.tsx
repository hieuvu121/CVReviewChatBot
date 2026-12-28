import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SAMPLE_REVIEW } from '../../../test/sample-review';
import { ReviewView } from '../ReviewView';

const { review } = SAMPLE_REVIEW;

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

describe('ReviewView', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('shows the verdict, 3 fixes, each rewritten bullet and 3 strengths, in that order', () => {
    render(<ReviewView review={review} />);

    expect(screen.getByRole('heading', { name: 'Your review' })).toBeInTheDocument();
    expect(screen.getByText(review.verdict)).toBeInTheDocument();
    const fixes = screen.getByRole('region', { name: 'Fix these first' });
    expect(within(fixes).getAllByRole('listitem')).toHaveLength(3);
    const strengths = screen.getByRole('region', { name: 'What already works' });
    expect(within(strengths).getAllByRole('listitem')).toHaveLength(3);
    const order = screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(order).toEqual(['Fix these first', 'Rewritten bullet points', 'What already works']);
    expect(screen.getByText('Built APIs for the sales system')).toBeInTheDocument();
    expect(
      screen.getByText('Kept the React dashboard fast for 40 support agents'),
    ).toBeInTheDocument();
  });

  it('shows text as plain text, never as HTML', () => {
    const tricky = { ...review, verdict: '<img src=x onerror=alert(1)> **bold**' };

    const { container } = render(<ReviewView review={tricky} />);

    expect(container.querySelector('img[src="x"], [onerror]')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)> **bold**')).toBeInTheDocument();
  });

  it('copies only the improved bullet and says so for two seconds', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<ReviewView review={review} />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy rewritten bullet 1' }));
    await act(() => Promise.resolve());

    expect(writeText).toHaveBeenCalledWith('Built 12 NestJS REST APIs that cut order time by [X%]');
    expect(screen.getByRole('button', { name: 'Copied rewritten bullet 1' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    expect(screen.getByRole('button', { name: 'Copy rewritten bullet 1' })).toBeInTheDocument();
  });

  it('says when copying failed', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')));
    render(<ReviewView review={review} />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy rewritten bullet 2' }));

    expect(
      await screen.findByRole('button', { name: 'Copy failed rewritten bullet 2' }),
    ).toBeInTheDocument();
  });

  it('starts with the strengths collapsed on a phone, behind a toggle', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    render(<ReviewView review={review} />);
    const toggle = screen.getByRole('button', { name: 'What already works · 3' });

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Relevant stack')).not.toBeVisible();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Relevant stack')).toBeVisible();
    vi.unstubAllGlobals();
  });
});
