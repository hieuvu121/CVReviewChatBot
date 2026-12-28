import { useEffect, useState } from 'react';

import checkIcon from '../../assets/icons/check.svg';
import copyIcon from '../../assets/icons/copy.svg';

type CopyState = 'idle' | 'copied' | 'failed';

const RESET_AFTER_MS = 2_000;

const LABELS: Record<CopyState, string> = {
  idle: 'Copy',
  copied: 'Copied',
  failed: 'Copy failed',
};

interface CopyButtonProps {
  text: string;
  /** Read by screen readers after "Copy", e.g. "rewritten bullet 1". */
  what: string;
}

/** Copies `text` to the clipboard and says so for two seconds. */
export function CopyButton({ text, what }: CopyButtonProps) {
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return undefined;
    const timer = setTimeout(() => setState('idle'), RESET_AFTER_MS);
    return () => clearTimeout(timer);
  }, [state]);

  function copy() {
    if (!navigator.clipboard) {
      setState('failed');
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => setState('copied'),
      () => setState('failed'),
    );
  }

  return (
    <button
      type="button"
      className="button button--ghost copy-button"
      aria-label={`${LABELS[state]} ${what}`}
      onClick={copy}
    >
      <img
        className="icon"
        src={state === 'copied' ? checkIcon : copyIcon}
        width={20}
        height={20}
        alt=""
      />
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  );
}
