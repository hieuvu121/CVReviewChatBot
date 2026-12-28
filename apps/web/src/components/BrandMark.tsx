/** The app's name with its teal "CV" mark, as in the Figma top bar and upload header. */
export function BrandMark() {
  return (
    <span className="brand">
      <span className="brand__mark" aria-hidden="true">
        CV
      </span>
      <span className="brand__name">CV Feedback</span>
    </span>
  );
}
