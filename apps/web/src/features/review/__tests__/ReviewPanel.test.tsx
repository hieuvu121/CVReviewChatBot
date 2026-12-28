import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reviewSession } from '../../../session/session-store';
import { SAMPLE_REVIEW } from '../../../test/sample-review';
import { ReviewPanel } from '../ReviewPanel';

const fetchMock = vi.fn<typeof fetch>();

function errorResponse(status: number, error: object) {
  return new Response(JSON.stringify({ error }), { status });
}

describe('ReviewPanel', () => {
  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a skeleton, then the review, and keeps it in the session', async () => {
    fetchMock.mockResolvedValue(Response.json(SAMPLE_REVIEW));

    render(<ReviewPanel cvText="Alex Example CV" />);

    expect(screen.getByRole('status')).toHaveTextContent('Reviewing your CV… usually 5–15 seconds');
    expect(await screen.findByText(SAMPLE_REVIEW.review.verdict)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/review');
    expect(init?.body).toBe(JSON.stringify({ cvText: 'Alex Example CV' }));
    expect(reviewSession.read()).toEqual(SAMPLE_REVIEW);
  });

  it('uses the stored review after a refresh, without calling the AI', () => {
    reviewSession.write(SAMPLE_REVIEW);

    render(<ReviewPanel cvText="Alex Example CV" />);

    expect(screen.getByText(SAMPLE_REVIEW.review.verdict)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the error in place, with Try again that calls the AI again', async () => {
    fetchMock
      .mockResolvedValueOnce(
        errorResponse(503, {
          type: 'ai_unavailable',
          message: 'The AI is busy right now.',
          retryable: true,
          reason: 'temporarily_unavailable',
        }),
      )
      .mockResolvedValueOnce(Response.json(SAMPLE_REVIEW));
    render(<ReviewPanel cvText="Alex Example CV" />);

    expect(await screen.findByText('The AI is busy right now.')).toBeInTheDocument();
    expect(screen.getByText('Your CV is kept. Try again in a moment.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(SAMPLE_REVIEW.review.verdict)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('says when the daily quota will be back', async () => {
    fetchMock.mockResolvedValue(
      errorResponse(503, {
        type: 'ai_unavailable',
        message: 'The free AI quota is used up for today.',
        retryable: true,
        retryAfter: 7_000,
        reason: 'quota_exhausted',
      }),
    );

    render(<ReviewPanel cvText="Alex Example CV" />);

    expect(await screen.findByText('You can try again in about 2 hours.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
  });

  it('shows a connection error when the request does not go through', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    render(<ReviewPanel cvText="Alex Example CV" />);

    expect(await screen.findByText(/You seem to be offline/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });

  it('shows a document that is not a CV as a final error, without Try again', async () => {
    fetchMock.mockResolvedValue(
      errorResponse(422, {
        type: 'not_a_cv',
        message: "This file doesn't look like a CV, so we didn't review it.",
        retryable: false,
      }),
    );

    render(<ReviewPanel cvText="Invoice 2026-114. Total due: 120 USD." />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("This file doesn't look like a CV");
    expect(alert).toHaveTextContent('Press Start over to upload your CV.');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(reviewSession.read()).toBeUndefined();
  });

  it('cancels the request when it goes away', () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const { unmount } = render(<ReviewPanel cvText="Alex Example CV" />);

    unmount();

    expect(fetchMock.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  });
});
