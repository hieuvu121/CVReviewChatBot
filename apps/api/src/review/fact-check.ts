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

/** A dash between clauses: what follows starts a new clause, like a sentence. */
const CLAUSE_DASH = /^[—–-]$/;

/** A possessive ending: `FPT Software's` names the same employer as `FPT Software`. */
const POSSESSIVE = /['’]s$/i;

/** A word that claims a fact: it holds a digit or a capital letter past its first character,
 * or it is capitalised in the middle of a sentence (`using Jest`). */
function claimsFact(word: string, startsSentence: boolean): boolean {
  if (/\d/.test(word)) return true;
  if (/\p{Lu}/u.test(word.slice(1))) return true;
  return !startsSentence && /^\p{Lu}/u.test(word);
}

/**
 * Text in one comparable form: ligatures from PDF text (`ﬁ`) and accents (`Hà Nội`) removed,
 * thousands separators dropped (`1,000` → `1000`), lower case.
 */
function comparable(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .toLowerCase();
}

/** Where a term is looked up: the CV as is, and without spaces (`30 %`, `Ha Noi` → `Hanoi`). */
function inCv(term: string, cv: { text: string; compact: string }): boolean {
  const wanted = comparable(term);
  return cv.text.includes(wanted) || cv.compact.includes(wanted);
}

/**
 * The parts of a word that each name something: `React-based` → `React`, `based`;
 * `TypeScript/React` → both. Only the first part can start a sentence.
 */
function factParts(word: string, startsSentence: boolean): string[] {
  if (GENERIC_TERMS.has(word.toLowerCase())) return [];
  return word
    .replace(POSSESSIVE, '')
    .split(/[-/]/)
    .filter((part, index) => part !== '' && claimsFact(part, startsSentence && index === 0))
    .filter((part) => !GENERIC_TERMS.has(part.toLowerCase()));
}

/** The numbers and names in `improved` that the CV does not contain, in order. */
export function inventedTerms(improved: string, cvText: string): string[] {
  const text = comparable(cvText);
  const cv = { text, compact: text.replace(/\s+/g, '') };
  const invented: string[] = [];
  let startsSentence = true;
  for (const raw of improved.replace(PLACEHOLDER, ' ').split(/\s+/)) {
    const word = raw.replace(EDGE_PUNCTUATION, '');
    const nextStartsSentence = /[.!?:]$/.test(raw) || CLAUSE_DASH.test(raw);
    for (const part of factParts(word, startsSentence)) {
      if (!inCv(part, cv)) invented.push(part);
    }
    if (raw !== '') startsSentence = nextStartsSentence;
  }
  return invented;
}
