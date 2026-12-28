import chevronIcon from '../../assets/icons/chevron-right.svg';
import fileIcon from '../../assets/icons/file.svg';
import { TypingDots } from '../../components/TypingDots';
import { FilePicker } from './FilePicker';
import { formatFileSize } from './file-checks';
import type { UploadProgress as UploadStage } from './upload-cv';

interface UploadProgressProps {
  file: File;
  progress: UploadStage;
  /** A new file replaces the one uploading. */
  onFile: (file: File) => void;
}

const STEPS = ['Upload', 'Read', 'Review'] as const;

/** The chosen file and where it is: Upload › Read › Review (the review starts on the next screen). */
export function UploadProgress({ file, progress, onFile }: UploadProgressProps) {
  const current = progress.stage === 'uploading' ? 0 : 1;
  return (
    <div className="upload-progress">
      <div className="upload-progress__file">
        <span className="upload-progress__tile">
          <img className="icon" src={fileIcon} width={20} height={20} alt="" />
        </span>
        <p className="upload-progress__name">
          <span className="upload-progress__file-name">{file.name}</span>
          <span className="upload-progress__file-size">{formatFileSize(file.size)}</span>
        </p>
      </div>

      <ol className="upload-steps" aria-label="Progress">
        {STEPS.map((step, index) => (
          <li
            key={step}
            className={`upload-steps__step${index <= current ? ' upload-steps__step--reached' : ''}`}
            aria-current={index === current ? 'step' : undefined}
          >
            {index > 0 && <img className="icon" src={chevronIcon} width={16} height={16} alt="" />}
            {index < current ? `✓ ${step}` : step}
          </li>
        ))}
      </ol>

      {progress.stage === 'uploading' && progress.percent > 0 && (
        <div
          className="upload-progress__bar"
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
        >
          <span style={{ width: `${progress.percent}%` }} />
        </div>
      )}
      <p role="status" className="upload-progress__status">
        {progress.stage === 'reading' && <TypingDots />}
        {progress.stage === 'reading' && 'Reading your CV…'}
        {progress.stage === 'uploading' &&
          (progress.percent > 0 ? `Uploading… ${progress.percent}%` : 'Starting upload…')}
      </p>

      <FilePicker label="Choose another file" variant="ghost" onFile={onFile} />
    </div>
  );
}
