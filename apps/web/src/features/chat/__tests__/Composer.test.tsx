import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Composer } from '../Composer';

function setup(props: { enabled?: boolean; busy?: boolean } = {}) {
  const onSend = vi.fn();
  const onStop = vi.fn();
  render(
    <Composer
      enabled={props.enabled ?? true}
      busy={props.busy ?? false}
      onSend={onSend}
      onStop={onStop}
    />,
  );
  const field = screen.getByLabelText('Ask about your CV');
  const type = (value: string) => fireEvent.change(field, { target: { value } });
  const sendButton = screen.queryByRole('button', { name: 'Send question' });
  return { onSend, onStop, field, type, sendButton };
}

describe('Composer', () => {
  it('sends with Enter and clears the box, keeping the focus there', () => {
    const { onSend, field, type } = setup();
    field.focus();
    type('How can I improve my summary?');

    fireEvent.keyDown(field, { key: 'Enter' });

    expect(onSend).toHaveBeenCalledWith('How can I improve my summary?');
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
  });

  it('adds a line with Shift+Enter instead of sending', () => {
    const { onSend, field, type } = setup();
    type('First line');

    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it('never sends while an input method is composing (e.g. Vietnamese Telex)', () => {
    const { onSend, field, type } = setup();
    type('Toi muon hoi');

    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });

    expect(onSend).not.toHaveBeenCalled();
  });

  it('sends with the Send button', () => {
    const { onSend, type, sendButton } = setup();
    type('Which fix first?');

    fireEvent.click(sendButton!);

    expect(onSend).toHaveBeenCalledWith('Which fix first?');
  });

  it('does not send an empty question', () => {
    const { onSend, field, type, sendButton } = setup();
    type('   ');

    fireEvent.keyDown(field, { key: 'Enter' });

    expect(onSend).not.toHaveBeenCalled();
    expect(sendButton).toBeDisabled();
  });

  it('shows a counter near the limit and blocks a question over 500 characters', () => {
    const { onSend, field, type, sendButton } = setup();

    type('x'.repeat(399));
    expect(screen.queryByText(/\/ 500/)).not.toBeInTheDocument();

    type('x'.repeat(400));
    expect(screen.getByText(/^400 \/ 500/)).toHaveTextContent('400 / 500 characters');
    expect(sendButton).toBeEnabled();

    type('x'.repeat(501));
    expect(field).toHaveAccessibleDescription('501 / 500 characters — shorten your question');
    expect(sendButton).toBeDisabled();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('is disabled with a reason until the review has loaded', () => {
    const { field, sendButton } = setup({ enabled: false });

    expect(field).toBeDisabled();
    expect(field).toHaveAttribute('placeholder', 'The chat opens when your review is ready');
    expect(sendButton).toBeDisabled();
  });

  it('lets the user type the next question while a reply streams, but not send it', () => {
    const { onSend, field, type } = setup({ busy: true });
    type('Next question');

    fireEvent.keyDown(field, { key: 'Enter' });

    expect(field).toBeEnabled();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('turns Send into Stop while a reply streams', () => {
    const { onStop, sendButton } = setup({ busy: true });

    expect(sendButton).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop reply' }));

    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('stops with Escape while a reply streams, and not otherwise', () => {
    const idle = setup();
    fireEvent.keyDown(idle.field, { key: 'Escape' });
    expect(idle.onStop).not.toHaveBeenCalled();
  });

  it('stops with Escape from the message box', () => {
    const { onStop, field } = setup({ busy: true });

    fireEvent.keyDown(field, { key: 'Escape' });

    expect(onStop).toHaveBeenCalledTimes(1);
  });
});
