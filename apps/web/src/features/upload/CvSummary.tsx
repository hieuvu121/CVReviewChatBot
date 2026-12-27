import type { CvExtractResponse } from '@cv-review/shared';

interface CvSummaryProps {
  cv: CvExtractResponse;
}

/** The CV being reviewed, with what the user should know about how it was read. */
export function CvSummary({ cv }: CvSummaryProps) {
  return (
    <section className="card cv-summary" aria-label="Your CV">
      <p>
        <strong>{cv.fileName}</strong>{' '}
        <span className="cv-summary__meta">
          · {cv.pageCount} {cv.pageCount === 1 ? 'page' : 'pages'}
        </span>
      </p>
      {cv.truncated && (
        <p className="notice">Your CV is long, so only its first part will be reviewed.</p>
      )}
      {cv.likelyNonEnglish && (
        <p className="notice">
          This app is designed for English CVs. The review will still be in English.
        </p>
      )}
    </section>
  );
}
