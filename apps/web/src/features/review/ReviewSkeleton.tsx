/** Shown while the AI writes the review; the shapes match the cards that follow. */
export function ReviewSkeleton() {
  return (
    <div className="review-skeleton" aria-busy="true">
      <p role="status" className="review-skeleton__status">
        Reading your CV like a recruiter would… This takes about 10 seconds.
      </p>
      <div className="skeleton skeleton--verdict" />
      <div className="review__columns">
        {['strengths', 'fixes'].map((column) => (
          <div key={column} className="review-skeleton__column">
            {[1, 2, 3].map((row) => (
              <div key={row} className="skeleton skeleton--point" />
            ))}
          </div>
        ))}
      </div>
      <div className="skeleton skeleton--bullet" />
    </div>
  );
}
