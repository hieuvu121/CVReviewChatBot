import { useRef } from 'react';

interface StartOverProps {
  /** Runs after the user confirms: deletes the session (F6 2). */
  onConfirm: () => void;
}

/**
 * The Start over button and its confirmation (F7 5, Figma 5a). A native modal <dialog>: it keeps
 * the focus inside, Escape closes it, and the focus goes back to Start over when it closes.
 */
export function StartOver({ onConfirm }: StartOverProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  function open() {
    dialog.current?.showModal();
    // The safe choice has the focus, so Enter by mistake deletes nothing.
    cancel.current?.focus();
  }

  function close() {
    dialog.current?.close();
  }

  function confirm() {
    close();
    onConfirm();
  }

  return (
    <>
      <button type="button" className="button button--ghost" ref={opener} onClick={open}>
        Start over
      </button>
      <dialog
        ref={dialog}
        className="dialog"
        aria-labelledby="start-over-title"
        aria-describedby="start-over-text"
        onClose={() => opener.current?.focus()}
      >
        <h2 id="start-over-title" className="dialog__title">
          Start over?
        </h2>
        <p id="start-over-text" className="dialog__text">
          This deletes your CV, its review and this chat from this browser tab. You can&apos;t undo
          this.
        </p>
        <div className="dialog__actions">
          <button type="button" className="button button--secondary" ref={cancel} onClick={close}>
            Cancel
          </button>
          <button type="button" className="button" onClick={confirm}>
            Delete and start over
          </button>
        </div>
      </dialog>
    </>
  );
}
