import type { CvExtractResponse } from '@cv-review/shared';

import fileIcon from '../../assets/icons/file-small.svg';
import { InfoNote } from '../../components/InfoNote';
import { formatFileSize } from './file-checks';

interface CvSummaryProps {
  cv: CvExtractResponse;
}

/** The CV being reviewed, how long it is kept, and what to know about how it was read. */
export function CvSummary({ cv }: CvSummaryProps) {
  const pages = `${cv.pageCount} ${cv.pageCount === 1 ? 'page' : 'pages'}`;
  return (
    <section className="cv-summary" aria-label="Your CV">
      <p className="cv-summary__file">
        <img className="icon" src={fileIcon} width={16} height={16} alt="" />
        <span>
          <span className="cv-summary__name">{cv.fileName}</span> · {pages} ·{' '}
          {formatFileSize(cv.sizeBytes)}
        </span>
      </p>
      <p className="notice">
        Your CV and this chat stay in this browser tab only. They are deleted when you close the tab
        or press Start over.
      </p>
      {cv.likelyNonEnglish && (
        <InfoNote>
          This app is designed for English CVs. The review will still be in English.
        </InfoNote>
      )}
      {cv.truncated && (
        <InfoNote>Your CV is long, so only its first part will be reviewed.</InfoNote>
      )}
    </section>
  );
}
