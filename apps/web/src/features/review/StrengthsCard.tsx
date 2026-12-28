import type { ReviewPoint } from '@cv-review/shared';
import { useState } from 'react';

import checkIcon from '../../assets/icons/check.svg';
import chevronIcon from '../../assets/icons/chevron-down.svg';
import { useMediaQuery } from '../../components/useMediaQuery';

const TITLE = 'What already works';

/**
 * The strengths, last in the review (F7 5). On a phone the card starts collapsed behind a
 * 44 px toggle, so the fixes and rewritten bullets come first; wider screens always show it.
 */
export function StrengthsCard({ strengths }: { strengths: ReviewPoint[] }) {
  const wide = useMediaQuery('(min-width: 40rem)');
  const [expanded, setExpanded] = useState(false);
  const open = wide || expanded;

  return (
    <section className="card review-card" aria-labelledby="review-strengths">
      <h3 id="review-strengths" className="review-card__title">
        {wide ? (
          TITLE
        ) : (
          <button
            type="button"
            className="review-card__toggle"
            aria-expanded={expanded}
            aria-controls="review-strengths-list"
            onClick={() => setExpanded(!expanded)}
          >
            {TITLE} · {strengths.length}
            <img
              className={`icon review-card__chevron${expanded ? ' review-card__chevron--open' : ''}`}
              src={chevronIcon}
              width={20}
              height={20}
              alt=""
            />
          </button>
        )}
      </h3>
      <ul id="review-strengths-list" className="review-points" hidden={!open}>
        {strengths.map((point) => (
          <li key={point.title} className="review-points__item">
            <img
              className="icon review-points__check"
              src={checkIcon}
              width={20}
              height={20}
              alt=""
            />
            <div>
              <p className="review-points__title">{point.title}</p>
              <p className="review-points__detail">{point.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
