/** Lower case, bullet signs and punctuation gone, spaces collapsed: "• Built APIs," → "built apis". */
export function normaliseForMatch(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const MIN_WORD_SHARE = 0.8;

/**
 * Whether a bullet the AI says it copied is really in the CV (DECISIONS → Review schema).
 * Approximate, because PDF text can break lines or change punctuation.
 */
export function isBulletFromCv(original: string, cvText: string): boolean {
  const bullet = normaliseForMatch(original);
  const cv = normaliseForMatch(cvText);
  if (bullet === '') return false;
  if (` ${cv} `.includes(` ${bullet} `)) return true;

  const cvWords = new Set(cv.split(' '));
  const words = bullet.split(' ');
  const found = words.filter((word) => cvWords.has(word)).length;
  return found / words.length >= MIN_WORD_SHARE;
}
