import { TypingDots } from '../../components/TypingDots';

/** Card shapes for the skeleton: number of title-and-detail rows in each. */
const CARDS = [3, 2];

/** Shown while the AI writes the review, in the shape of what follows (F7 5). */
export function ReviewSkeleton() {
  return (
    <div className="review-skeleton" aria-busy="true">
      <p role="status" className="review-skeleton__status">
        <TypingDots />
        Reviewing your CV… usually 5–15 seconds
      </p>
      <div className="review-skeleton__lines">
        <span className="skeleton skeleton--eyebrow" />
        <span className="skeleton skeleton--lead" />
        <span className="skeleton skeleton--lead skeleton--short" />
      </div>
      {CARDS.map((rows, card) => (
        <div key={card} className="card review-skeleton__card">
          <span className="skeleton skeleton--title" />
          {Array.from({ length: rows }, (_, row) => (
            <span key={row} className="review-skeleton__row">
              <span className="skeleton skeleton--line skeleton--short" />
              <span className="skeleton skeleton--line" />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
