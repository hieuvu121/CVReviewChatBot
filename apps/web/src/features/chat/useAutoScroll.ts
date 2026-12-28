import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

/** "At the bottom" leaves room for rounding and the last line (F3-chat.md → 7). */
const NEAR_BOTTOM_PX = 80;

interface AutoScroll {
  /** Attach to the scrolling element. */
  ref: RefObject<HTMLElement | null>;
  /** False once the user scrolled up during a reply: show the "Latest" button. */
  following: boolean;
  onScroll: () => void;
  scrollToLatest: () => void;
}

function toBottom(element: HTMLElement | null) {
  if (element) element.scrollTop = element.scrollHeight;
}

/**
 * Follows a streaming reply while the user stays at the bottom of the scrolling element, and
 * stops following as soon as they scroll up. Not smooth on purpose: smooth scrolling lags.
 */
export function useAutoScroll({
  streaming,
  content,
}: {
  streaming: boolean;
  content: unknown;
}): AutoScroll {
  const ref = useRef<HTMLElement>(null);
  const [following, setFollowing] = useState(true);
  const followingRef = useRef(true);

  function follow(value: boolean) {
    followingRef.current = value;
    setFollowing(value);
  }

  function onScroll() {
    const element = ref.current;
    if (!element) return;
    follow(element.scrollHeight - element.scrollTop - element.clientHeight <= NEAR_BOTTOM_PX);
  }

  function scrollToLatest() {
    toBottom(ref.current);
    follow(true);
  }

  // After each render of new text, before paint, so the reply never jumps.
  useLayoutEffect(() => {
    if (streaming && followingRef.current) toBottom(ref.current);
  }, [streaming, content]);

  return { ref, following, onScroll, scrollToLatest };
}
