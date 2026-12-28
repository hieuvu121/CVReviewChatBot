import { type DragEvent, useState } from 'react';

import uploadIcon from '../../assets/icons/upload.svg';
import { FilePicker } from './FilePicker';
import './Dropzone.css';

interface DropzoneProps {
  onFile: (file: File) => void;
}

/** Drag a PDF here, or choose one. On touch screens, where nothing can be dragged, it says so. */
export function Dropzone({ onFile }: DropzoneProps) {
  const [dragging, setDragging] = useState(false);

  function handleDrag(event: DragEvent<HTMLDivElement>, over: boolean) {
    event.preventDefault();
    setDragging(over);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  }

  return (
    <div
      className={`dropzone${dragging ? ' dropzone--active' : ''}`}
      onDragEnter={(event) => handleDrag(event, true)}
      onDragOver={(event) => handleDrag(event, true)}
      onDragLeave={(event) => handleDrag(event, false)}
      onDrop={handleDrop}
      data-testid="dropzone"
    >
      <span className="dropzone__icon">
        <img className="icon" src={uploadIcon} width={20} height={20} alt="" />
      </span>
      {dragging ? (
        <p className="dropzone__title">Drop to upload</p>
      ) : (
        <>
          <p className="dropzone__title dropzone__title--pointer">Drag your CV here, or</p>
          <p className="dropzone__title dropzone__title--touch">Upload your CV</p>
          <FilePicker label="Choose a PDF" variant="primary" onFile={onFile} />
        </>
      )}
      <p className="dropzone__hint">PDF, up to 4 MB</p>
    </div>
  );
}
