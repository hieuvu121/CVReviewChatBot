/** Lower case, bullet signs and punctuation gone, spaces collapsed: "• Built APIs," → "built apis". */
export function normaliseForMatch(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const PHRASE_WORDS = 3;
const MIN_PHRASE_SHARE = 0.8;

/** Every run of 3 words in a row: "built apis for sales" → "built apis for", "apis for sales". */
function phrases(words: string[]): string[] {
  return Array.from({ length: words.length - PHRASE_WORDS + 1 }, (_, index) =>
    words.slice(index, index + PHRASE_WORDS).join(' '),
  );
}

/**
 * Whether a bullet the AI says it copied is really in the CV (DECISIONS → Review schema).
 * Approximate, because PDF text can break lines or change punctuation: at least 80 % of the
 * bullet's 3-word phrases must appear in the CV, so words scattered over the CV do not count.
 */
export function isBulletFromCv(original: string, cvText: string): boolean {
  const bullet = normaliseForMatch(original);
  const cv = normaliseForMatch(cvText);
  if (bullet === '') return false;
  if (` ${cv} `.includes(` ${bullet} `)) return true;

  const words = bullet.split(' ');
  // Too short for phrases: only an exact match (above) counts.
  if (words.length < PHRASE_WORDS) return false;

  const cvPhrases = new Set(phrases(cv.split(' ')));
  const bulletPhrases = phrases(words);
  const found = bulletPhrases.filter((phrase) => cvPhrases.has(phrase)).length;
  return found / bulletPhrases.length >= MIN_PHRASE_SHARE;
}
