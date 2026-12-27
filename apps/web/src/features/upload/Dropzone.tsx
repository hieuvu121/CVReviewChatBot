import { type DragEvent, useId, useState } from 'react';

import './Dropzone.css';

interface DropzoneProps {
  onFile: (file: File) => void;
  disabled?: boolean;
}

/**
 * Drag a PDF here, or choose one. The picker is a real file input behind its label,
 * so it works with the keyboard, screen readers and on phones.
 */
export function Dropzone({ onFile, disabled = false }: DropzoneProps) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  function handleDrag(event: DragEvent<HTMLDivElement>, over: boolean) {
    event.preventDefault();
    if (!disabled) setDragging(over);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !disabled) onFile(file);
  }

  return (
    <div
      className={`dropzone${dragging ? ' dropzone--active' : ''}${disabled ? ' dropzone--disabled' : ''}`}
      onDragEnter={(event) => handleDrag(event, true)}
      onDragOver={(event) => handleDrag(event, true)}
      onDragLeave={(event) => handleDrag(event, false)}
      onDrop={handleDrop}
      data-testid="dropzone"
    >
      <p className="dropzone__title">Drop your CV here</p>
      <p className="dropzone__hint">PDF, up to 4 MB</p>
      <input
        id={inputId}
        className="visually-hidden dropzone__input"
        type="file"
        accept="application/pdf,.pdf"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so choosing the same file again still fires a change.
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
      <label htmlFor={inputId} className="button dropzone__button">
        Choose a PDF
      </label>
    </div>
  );
}
