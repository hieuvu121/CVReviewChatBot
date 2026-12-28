const ITEMS = [
  { title: 'A one-line verdict', detail: 'How your CV reads at a glance' },
  { title: '3 fixes, in order', detail: 'What to change first' },
  { title: 'Rewritten bullets', detail: 'Before → After, ready to copy' },
];

/** "What you get", shown before a file is chosen. */
export function UploadPreview() {
  return (
    <ul className="upload-preview" aria-label="What you get">
      {ITEMS.map((item) => (
        <li key={item.title} className="upload-preview__item">
          <p className="upload-preview__title">{item.title}</p>
          <p className="upload-preview__detail">{item.detail}</p>
        </li>
      ))}
    </ul>
  );
}
