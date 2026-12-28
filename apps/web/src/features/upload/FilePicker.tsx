import { useId } from 'react';

interface FilePickerProps {
  label: string;
  /** Primary in the empty dropzone, ghost while a file is uploading. */
  variant: 'primary' | 'ghost';
  onFile: (file: File) => void;
}

/**
 * A real file input behind its label, so it works with the keyboard, screen readers and on
 * phones. The input is hidden; the label looks like a button and shows the input's focus.
 */
export function FilePicker({ label, variant, onFile }: FilePickerProps) {
  const inputId = useId();
  return (
    <>
      <input
        id={inputId}
        className="visually-hidden file-picker__input"
        type="file"
        accept="application/pdf,.pdf"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so choosing the same file again still fires a change.
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
      <label
        htmlFor={inputId}
        className={`button file-picker__button${variant === 'ghost' ? ' button--ghost' : ''}`}
      >
        {label}
      </label>
    </>
  );
}
