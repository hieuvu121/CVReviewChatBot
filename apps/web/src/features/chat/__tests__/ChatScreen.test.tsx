import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
const token = (text: string) => `event: token\ndata: ${JSON.stringify({ text })}\n\n`;

/** A stream that sends one token and stays open until the request is aborted. */
function openStream(firstToken: string, signal: AbortSignal): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(token(firstToken)));
      signal.addEventListener('abort', () =>
        controller.error(new DOMException('Aborted', 'AbortError')),
      );
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

function ask(question: string) {
  const field = screen.getByLabelText('Ask about your CV');
  fireEvent.change(field, { target: { value: question } });
  fireEvent.keyDown(field, { key: 'Enter' });
}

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

  it('starts over from the top bar once the user confirms', () => {
    reviewSession.write(SAMPLE_REVIEW);
    const onStartOver = vi.fn();
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={onStartOver} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.getByRole('dialog', { name: 'Start over?' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(onStartOver).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete and start over' }));

    expect(onStartOver).toHaveBeenCalledOnce();
  });

  it('keeps everything when Start over is cancelled, and gives the focus back', () => {
    reviewSession.write(SAMPLE_REVIEW);
    const onStartOver = vi.fn();
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={onStartOver} />);
    const startOver = screen.getByRole('button', { name: 'Start over' });

    fireEvent.click(startOver);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(startOver).toHaveFocus();
    expect(onStartOver).not.toHaveBeenCalled();
  });

  it('Stop ends the reply, keeps its text and gives Send back', async () => {
    reviewSession.write(SAMPLE_REVIEW);
    fetchMock.mockImplementation((_url, init) =>
      Promise.resolve(openStream('A first part that keeps coming', init!.signal!)),
    );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    ask('Rewrite my summary');
    const stop = await screen.findByRole('button', { name: 'Stop reply' });
    expect(await screen.findByText('A first part that keeps coming')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Waiting for reply');
    fireEvent.click(stop);

    expect(screen.getByText('Stopped')).toBeInTheDocument();
    expect(screen.getByText('A first part that keeps coming')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send question' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Reply stopped');
  });

  it('shows an error in the chat, and Try again asks the same question again', async () => {
    reviewSession.write(SAMPLE_REVIEW);
    const busy = { type: 'ai_unavailable', message: 'The AI is busy right now.', retryable: true };
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: busy }), { status: 503 }))
      .mockResolvedValueOnce(
        streamed(
          `${token('Here is a better summary.')}event: done\ndata: ${JSON.stringify(DONE)}\n\n`,
        ),
      );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    ask('Rewrite my summary');
    expect(await screen.findByText('The AI is busy right now.')).toBeInTheDocument();
    expect(screen.getByText('Rewrite my summary')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Here is a better summary.')).toBeInTheDocument();
    expect(screen.queryByText('The AI is busy right now.')).not.toBeInTheDocument();
    expect(screen.getAllByText('Rewrite my summary')).toHaveLength(1);
    const retried = JSON.parse(fetchMock.mock.calls[1]![1]!.body as string) as { question: string };
    expect(retried.question).toBe('Rewrite my summary');
  });

  it('keeps the composer closed and says why when the review failed for good', async () => {
    const notCv = {
      type: 'not_a_cv',
      message: "This file doesn't look like a CV.",
      retryable: false,
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: notCv }), { status: 422 }),
    );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    expect(await screen.findByText("This file doesn't look like a CV.")).toBeInTheDocument();
    const field = screen.getByLabelText('Ask about your CV');
    expect(field).toBeDisabled();
    // The reason changes one render after the error appears.
    await waitFor(() => expect(field).toHaveAttribute('placeholder', 'Start over to upload a CV'));
  });

  it('keeps the usual reason while a failed review can still be tried again', async () => {
    const busy = { type: 'ai_unavailable', message: 'The AI is busy right now.', retryable: true };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: busy }), { status: 503 }));
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    expect(await screen.findByText('The AI is busy right now.')).toBeInTheDocument();
    expect(screen.getByLabelText('Ask about your CV')).toHaveAttribute(
      'placeholder',
      'Chat opens after your review',
    );
  });

  it('closes the composer until tomorrow once the daily limit is reached', async () => {
    reviewSession.write(SAMPLE_REVIEW);
    const daily = {
      type: 'rate_limited',
      message: "You've reached today's limit.",
      retryable: true,
      retryAfter: 36_000,
    };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: daily }), { status: 429 }),
    );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    ask('Rewrite my summary');

    expect(await screen.findByText("You've reached today's limit.")).toBeInTheDocument();
    const field = screen.getByLabelText('Ask about your CV');
    expect(field).toBeDisabled();
    expect(field).toHaveAttribute('placeholder', 'You can ask again tomorrow');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it("offers the review's suggested questions as chips, sends one, then hides them", async () => {
    reviewSession.write(SAMPLE_REVIEW);
    fetchMock.mockResolvedValue(
      streamed(`${token('Here is how.')}event: done\ndata: ${JSON.stringify(DONE)}\n\n`),
    );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);
    const [first] = SAMPLE_REVIEW.review.suggestedQuestions!;

    fireEvent.click(screen.getByRole('button', { name: first }));

    expect(await screen.findByText('Here is how.')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toMatchObject({
      question: first,
    });
    expect(screen.queryByRole('button', { name: first })).not.toBeInTheDocument();
  });

  it('offers default questions when the review has none', () => {
    reviewSession.write({
      ...SAMPLE_REVIEW,
      review: { ...SAMPLE_REVIEW.review, suggestedQuestions: [] },
    });

    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    expect(
      screen.getByRole('button', { name: 'Which fix should I do first?' }),
    ).toBeInTheDocument();
  });

  it('renders the reply as Markdown, but the question as plain text', async () => {
    reviewSession.write(SAMPLE_REVIEW);
    fetchMock.mockResolvedValue(
      streamed(`${token('Use **numbers**.')}event: done\ndata: ${JSON.stringify(DONE)}\n\n`),
    );
    render(<ChatScreen cv={SAMPLE_CV} onStartOver={() => undefined} />);

    ask('Why **bold**?');

    expect((await screen.findByText('numbers')).tagName).toBe('STRONG');
    expect(screen.getByText('Why **bold**?')).toBeInTheDocument();
  });
});
