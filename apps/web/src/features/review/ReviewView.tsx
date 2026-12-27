import type { Review, ReviewPoint } from '@cv-review/shared';

import { CopyButton } from './CopyButton';
import './ReviewView.css';

function PointList({
  title,
  points,
  tone,
}: {
  title: string;
  points: ReviewPoint[];
  tone: 'strength' | 'fix';
}) {
  return (
    <section
      className={`review__points review__points--${tone}`}
      aria-labelledby={`review-${tone}`}
    >
      <h3 id={`review-${tone}`}>{title}</h3>
      <ol>
        {points.map((point) => (
          <li key={point.title}>
            <p className="review__point-title">{point.title}</p>
            <p className="review__point-detail">{point.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** F2: the structured review as scannable cards. Plain text only: React escapes all of it. */
export function ReviewView({ review }: { review: Review }) {
  return (
    <article className="review" aria-labelledby="review-title">
      <h2 id="review-title" className="visually-hidden">
        Your review
      </h2>
      <p className="review__verdict">{review.verdict}</p>

      <div className="review__columns">
        <PointList title="Strengths" points={review.strengths} tone="strength" />
        <PointList title="Fixes" points={review.fixes} tone="fix" />
      </div>

      <section className="review__bullets" aria-labelledby="review-bullets">
        <h3 id="review-bullets">Rewritten bullet points</h3>
        {review.rewrittenBullets.map((bullet, index) => (
          <div className="card bullet" key={bullet.original}>
            <p className="bullet__label">Before</p>
            <p className="bullet__before">{bullet.original}</p>
            <p className="bullet__label">After</p>
            <p className="bullet__after">{bullet.improved}</p>
            <p className="bullet__reason">{bullet.reason}</p>
            <CopyButton text={bullet.improved} what={`rewritten bullet ${index + 1}`} />
          </div>
        ))}
      </section>
    </article>
  );
}
