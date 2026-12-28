import type { ApiError } from '@cv-review/shared';

import alertIcon from '../assets/icons/alert.svg';
import clockIcon from '../assets/icons/clock.svg';
import retryIcon from '../assets/icons/retry.svg';
import shieldIcon from '../assets/icons/shield.svg';
import wifiOffIcon from '../assets/icons/wifi-off.svg';
import { type AlertContext, type AlertKind, alertContent } from './alert-content';
import { useCountdown } from './useCountdown';

const ICONS: Record<AlertKind, string> = {
  error: alertIcon,
  offline: wifiOffIcon,
  wait: clockIcon,
  'daily-limit': clockIcon,
  temporary: retryIcon,
};

interface ErrorAlertProps {
  error: ApiError;
  /** Where it is shown; decides the hint (F7 4). */
  context: AlertContext;
  /** Shown as "Try again" only when the error can be retried. */
  onRetry?: () => void;
}

/**
 * The one error component (API.md → Error format). Final errors are red and announced at once;
 * the rest are neutral and polite. A rate limit counts down on the button, which turns on at 0;
 * only the button changes each second, so the countdown is not read out every second.
 */
export function ErrorAlert({ error, context, onRetry }: ErrorAlertProps) {
  const content = alertContent(error, context);
  const secondsLeft = useCountdown(content.countdownSeconds);
  const waiting = secondsLeft !== undefined && secondsLeft > 0;
  const icon = error.type === 'cv_unsafe' ? shieldIcon : ICONS[content.kind];

  return (
    <div className={`alert alert--${content.kind}`}>
      <img className="icon" src={icon} width={20} height={20} alt="" />
      <div className="alert__body">
        <div role={content.kind === 'error' ? 'alert' : 'status'} className="alert__text">
          <p>{error.message}</p>
          {content.hint && <p className="alert__hint">{content.hint}</p>}
        </div>
        {content.canRetry && onRetry && (
          <button
            type="button"
            className="button button--secondary"
            disabled={waiting}
            onClick={onRetry}
          >
            {waiting ? `Try again in ${secondsLeft} s` : 'Try again'}
          </button>
        )}
      </div>
    </div>
  );
}
