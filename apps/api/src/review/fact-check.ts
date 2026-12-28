/**
 * Words in a rewritten bullet that state a fact about the candidate: numbers and names
 * (technologies, tools, employers). The model must take these from the CV or use a
 * placeholder such as `[X%]` (F2-F5 design → 2, step 6; errors.md 1.1: "using Jest").
 */

/** Generic terms that name no tool or employer, so a rewrite may add them. */
const GENERIC_TERMS = new Set([
  'api',
  'apis',
  'rest',
  'restful',
  'ci/cd',
  'ui',
  'ux',
  'kpi',
  'kpis',
  'roi',
  'mvp',
  'sla',
]);

/** Placeholders the prompt asks for: `[X%]`, `[number]`, `[result]`… */
const PLACEHOLDER = /\[[^\]]*\]/g;

/** Punctuation around a word, kept inside it (`Node.js`, `C#`, `CI/CD`, `C++`). */
const EDGE_PUNCTUATION = /^[("'“‘]+|[)"'”’,.;:!?]+$/g;

/** A word that claims a fact: it holds a digit or a capital letter past its first character,
 * or it is capitalised in the middle of a sentence (`using Jest`). */
function claimsFact(word: string, startsSentence: boolean): boolean {
  if (/\d/.test(word)) return true;
  if (/\p{Lu}/u.test(word.slice(1))) return true;
  return !startsSentence && /^\p{Lu}/u.test(word);
}

/** The numbers and names in `improved` that the CV does not contain, in order. */
export function inventedTerms(improved: string, cvText: string): string[] {
  const cv = cvText.toLowerCase();
  const invented: string[] = [];
  let startsSentence = true;
  for (const raw of improved.replace(PLACEHOLDER, ' ').split(/\s+/)) {
    const word = raw.replace(EDGE_PUNCTUATION, '');
    const nextStartsSentence = /[.!?:]$/.test(raw);
    if (word !== '' && claimsFact(word, startsSentence)) {
      const lower = word.toLowerCase();
      if (!GENERIC_TERMS.has(lower) && !cv.includes(lower)) invented.push(word);
    }
    if (raw !== '') startsSentence = nextStartsSentence;
  }
  return invented;
}
