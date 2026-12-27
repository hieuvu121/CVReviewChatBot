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

  it('shows the verdict, 3 strengths, 3 fixes and each rewritten bullet', () => {
    render(<ReviewView review={review} />);

    expect(screen.getByText(review.verdict)).toBeInTheDocument();
    const strengths = screen.getByRole('region', { name: 'Strengths' });
    expect(within(strengths).getAllByRole('listitem')).toHaveLength(3);
    expect(
      within(screen.getByRole('region', { name: 'Fixes' })).getAllByRole('listitem'),
    ).toHaveLength(3);
    expect(screen.getByText('Built APIs for the sales system')).toBeInTheDocument();
    expect(
      screen.getByText('Kept the React dashboard fast for 40 support agents'),
    ).toBeInTheDocument();
  });

  it('shows text as plain text, never as HTML', () => {
    const tricky = { ...review, verdict: '<img src=x onerror=alert(1)> **bold**' };

    const { container } = render(<ReviewView review={tricky} />);

    expect(container.querySelector('img')).toBeNull();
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
});
