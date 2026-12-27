import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reviewSession } from '../../../session/session-store';
import { SAMPLE_CV } from '../../../test/sample-cv';
import { SAMPLE_REVIEW } from '../../../test/sample-review';
import { ChatScreen } from '../ChatScreen';

const fetchMock = vi.fn<typeof fetch>();

function streamed(body: string): Response {
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

const DONE = { provider: 'fake', model: 'm', usage: null, rateLimit: null };

describe('ChatScreen', () => {
  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the composer disabled while the review loads', () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));

    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    expect(screen.getByLabelText('Ask about your CV')).toBeDisabled();
  });

  it('shows the CV and the review, then answers a question in the conversation', async () => {
    reviewSession.write(SAMPLE_REVIEW);
    fetchMock.mockResolvedValue(
      streamed(
        `event: token\ndata: {"text":"Lead with the role you want."}\n\nevent: done\ndata: ${JSON.stringify(DONE)}\n\n`,
      ),
    );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);
    const field = screen.getByLabelText('Ask about your CV');
    expect(screen.getByRole('region', { name: 'Your CV' })).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_REVIEW.review.verdict)).toBeInTheDocument();
    expect(field).toBeEnabled();

    fireEvent.change(field, { target: { value: 'What should my summary say?' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    const chat = await screen.findByRole('list', { name: 'Follow-up chat' });
    expect(within(chat).getByText('What should my summary say?')).toBeInTheDocument();
    expect(await within(chat).findByText('Lead with the role you want.')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/chat');
    expect(JSON.parse(init!.body as string)).toMatchObject({
      cvText: SAMPLE_CV.cvText,
      review: SAMPLE_REVIEW.review,
      question: 'What should my summary say?',
    });
  });

  it('starts over from the top bar', () => {
    reviewSession.write(SAMPLE_REVIEW);
    const onStartOver = vi.fn();
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={onStartOver} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));

    expect(onStartOver).toHaveBeenCalled();
  });
});
