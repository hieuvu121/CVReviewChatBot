import type { ApiError } from '@cv-review/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { ErrorAlert } from '../ErrorAlert';

const LIMITED: ApiError = {
  type: 'rate_limited',
  message: 'Too many requests. Please wait a minute and try again.',
  retryable: true,
  retryAfter: 3,
};

describe('ErrorAlert', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces a final error at once, with no Try again', () => {
    const error: ApiError = { type: 'unsupported_file', message: 'Not a PDF.', retryable: false };
    render(<ErrorAlert error={error} context="upload" onRetry={vi.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Not a PDF.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps Try again off until the rate limit wait is over', () => {
    vi.useFakeTimers();
    const onRetry = vi.fn();
    render(<ErrorAlert error={LIMITED} context="chat" onRetry={onRetry} />);

    expect(screen.getByRole('status')).toHaveTextContent('Your question and this chat are kept.');
    expect(screen.getByRole('button', { name: 'Try again in 3 s' })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByRole('button', { name: 'Try again in 2 s' })).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('keeps the countdown out of the live region', () => {
    vi.useFakeTimers();
    render(<ErrorAlert error={LIMITED} context="chat" onRetry={vi.fn()} />);

    expect(screen.getByRole('status')).not.toHaveTextContent('Try again in');
  });

  it('offers Try again at once for a temporary error', () => {
    const busy: ApiError = { type: 'ai_unavailable', message: 'Busy.', retryable: true };
    const onRetry = vi.fn();
    render(<ErrorAlert error={busy} context="upload" onRetry={onRetry} />);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
