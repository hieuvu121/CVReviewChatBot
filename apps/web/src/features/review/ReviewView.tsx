import type { Review } from '@cv-review/shared';

import { CopyButton } from './CopyButton';
import { StrengthsCard } from './StrengthsCard';
import './ReviewView.css';

/**
 * F2: the structured review, in the order to act on it (F7 5): verdict, fixes, rewritten bullets,
 * then what already works. Plain text only: React escapes all of it.
 */
export function ReviewView({ review }: { review: Review }) {
  return (
    <article className="review" aria-labelledby="review-title">
      <div className="review__verdict">
        <h2 id="review-title" className="review__eyebrow">
          Your review
        </h2>
        <p className="review__lead">{review.verdict}</p>
      </div>

      <section className="card review-card" aria-labelledby="review-fixes">
        <h3 id="review-fixes" className="review-card__title">
          Fix these first
        </h3>
        <ol className="review-points">
          {review.fixes.map((point, index) => (
            <li key={point.title} className="review-points__item">
              <span className="review-points__number" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <p className="review-points__title">{point.title}</p>
                <p className="review-points__detail">{point.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="card review-card" aria-labelledby="review-bullets">
        <h3 id="review-bullets" className="review-card__title">
          Rewritten bullet points
        </h3>
        <ul className="bullets">
          {review.rewrittenBullets.map((bullet, index) => (
            <li className="bullet" key={bullet.original}>
              <p className="bullet__label">Before</p>
              <p className="bullet__before">{bullet.original}</p>
              <p className="bullet__label bullet__label--after">After</p>
              <p className="bullet__after">{bullet.improved}</p>
              <div className="bullet__footer">
                <p className="bullet__reason">{bullet.reason}</p>
                <CopyButton text={bullet.improved} what={`rewritten bullet ${index + 1}`} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <StrengthsCard strengths={review.strengths} />
    </article>
  );
}
