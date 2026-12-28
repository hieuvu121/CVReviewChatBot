import { useEffect, useState } from 'react';

const SECOND_MS = 1_000;

/** Seconds left, counting down once a second from `seconds` to 0; undefined when not counting. */
export function useCountdown(seconds: number | undefined): number | undefined {
  const [countdown, setCountdown] = useState({ from: seconds, left: seconds });

  // A new wait (another error) starts again from its own number, during render as React advises.
  if (countdown.from !== seconds) setCountdown({ from: seconds, left: seconds });

  const { left } = countdown;
  useEffect(() => {
    if (left === undefined || left <= 0) return undefined;
    const timer = setTimeout(
      () => setCountdown((current) => ({ ...current, left: left - 1 })),
      SECOND_MS,
    );
    return () => clearTimeout(timer);
  }, [left]);

  return left;
}
