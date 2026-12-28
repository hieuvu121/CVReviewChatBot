import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../App';
import { chatSession, cvSession, reviewSession } from '../session/session-store';
import { SAMPLE_REVIEW } from '../test/sample-review';
import { FakeXhr } from '../test/fake-xhr';
import { SAMPLE_CV } from '../test/sample-cv';

describe('App', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    // The review request stays pending: these tests are about the CV, not the review.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => undefined)),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts on the upload screen and tells how long the CV is kept', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Get clear feedback on your CV' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/stays in this browser tab only/)).toBeInTheDocument();
  });

  it('saves an uploaded CV to the session', async () => {
    render(<App />);
    const pdf = new File(['%PDF-1.4'], 'alex-cv.pdf', { type: 'application/pdf' });

    fireEvent.change(screen.getByLabelText('Choose a PDF'), { target: { files: [pdf] } });
    act(() => FakeXhr.last!.respond(200, SAMPLE_CV));

    expect(await screen.findByRole('region', { name: 'Your CV' })).toHaveTextContent('alex-cv.pdf');
    expect(cvSession.read()).toEqual(SAMPLE_CV);
  });

  it('restores the CV after a refresh, and Start over deletes it', () => {
    cvSession.write({ ...SAMPLE_CV, truncated: true, likelyNonEnglish: true });
    render(<App />);

    expect(screen.getByRole('region', { name: 'Your CV' })).toHaveTextContent(
      'alex-cv.pdf · 2 pages · 240 KB',
    );
    expect(screen.getByText(/only its first part will be reviewed/)).toBeInTheDocument();
    expect(screen.getByText(/designed for English CVs/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete and start over' }));

    expect(
      screen.getByRole('heading', { name: 'Get clear feedback on your CV' }),
    ).toBeInTheDocument();
    expect(cvSession.read()).toBeUndefined();
  });

  it('Start over deletes the CV, the review and the chat, and focuses the upload heading', () => {
    cvSession.write(SAMPLE_CV);
    reviewSession.write(SAMPLE_REVIEW);
    chatSession.write({
      entries: [{ id: '1', role: 'user', content: 'How can I improve my summary?' }],
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    });
    sessionStorage.setItem('other-app', 'kept');
    render(<App />);
    expect(screen.getByText(/this chat stay in this browser tab only/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete and start over' }));

    const ours = Object.keys(sessionStorage).filter((key) => key.startsWith('cv-review:'));
    expect(ours).toEqual([]);
    expect(sessionStorage.getItem('other-app')).toBe('kept');
    expect(screen.getByRole('heading', { name: 'Get clear feedback on your CV' })).toHaveFocus();
  });

  it('does not move the focus on a normal first visit', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Get clear feedback on your CV' }),
    ).not.toHaveFocus();
  });
});
