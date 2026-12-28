import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { AssistantEntry, ChatEntry } from '../chat-entries';
import { MessageList } from '../MessageList';

const BUSY = { type: 'ai_unavailable' as const, message: 'The AI is busy.', retryable: true };
const question: ChatEntry = { id: 'q', role: 'user', content: 'How do I start?' };
const reply = (fields: Partial<AssistantEntry>): AssistantEntry => ({
  id: 'a',
  role: 'assistant',
  content: '',
  status: 'complete',
  ...fields,
});

function show(entry: AssistantEntry) {
  const onRetry = vi.fn();
  render(<MessageList entries={[question, entry]} onRetry={onRetry} />);
  return onRetry;
}

describe('MessageList', () => {
  it('shows nothing before the first question', () => {
    const { container } = render(<MessageList entries={[]} onRetry={() => undefined} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the question and a typing indicator before the first token', () => {
    show(reply({ status: 'streaming' }));

    expect(screen.getByText('How do I start?')).toBeInTheDocument();
    expect(screen.getByText('The editor is replying')).toBeInTheDocument();
  });

  it('replaces the typing indicator with the text as it arrives', () => {
    show(reply({ status: 'streaming', content: 'Start with' }));

    expect(screen.getByText('Start with')).toBeInTheDocument();
    expect(screen.queryByText('The editor is replying')).not.toBeInTheDocument();
  });

  it('marks a stopped reply and keeps its text', () => {
    show(reply({ status: 'stopped', content: 'Partial' }));

    expect(screen.getByText('Partial')).toBeInTheDocument();
    expect(screen.getByText('Stopped')).toBeInTheDocument();
  });

  it('marks a cut-off reply', () => {
    show(reply({ status: 'truncated', content: 'Long' }));

    expect(screen.getByText('Reply cut off. Ask to continue.')).toBeInTheDocument();
  });

  it('shows the error in the chat with Try again for a failed reply', () => {
    const onRetry = show(reply({ status: 'failed', error: BUSY }));

    expect(screen.getByText('The AI is busy.')).toBeInTheDocument();
    expect(screen.getByText('Try again asks the same question again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledWith('a');
  });

  it('keeps the partial text of an interrupted reply above its error', () => {
    show(reply({ status: 'interrupted', content: 'Half an answer', error: BUSY }));

    expect(screen.getByText('Half an answer')).toBeInTheDocument();
    expect(screen.getByText('The AI is busy.')).toBeInTheDocument();
  });
});
