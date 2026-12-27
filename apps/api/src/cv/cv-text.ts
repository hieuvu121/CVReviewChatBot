import { CV_LIMITS } from './cv-limits.js';

/** Control characters except line breaks and tabs. */
const CONTROL_CHARACTERS = /[^\P{Cc}\n\t]/gu;

/** Text as the AI and the user will see it: NFC, no control characters, trimmed. */
export function cleanCvText(text: string): string {
  return text.normalize('NFC').replace(/\r\n?/g, '\n').replace(CONTROL_CHARACTERS, '').trim();
}

/** Non-space characters: what is left when a scanned page has no text layer. */
export function countVisibleCharacters(text: string): number {
  return text.replace(/\s/g, '').length;
}

const MIN_LETTERS_FOR_LANGUAGE_GUESS = 50;
const MAX_NON_ENGLISH_LETTER_SHARE = 0.2;

/**
 * A simple heuristic (DECISIONS.md → Review schema): many letters outside A–Z suggest
 * another language. Warn only: names with accents can tip it.
 */
export function isLikelyNonEnglish(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length < MIN_LETTERS_FOR_LANGUAGE_GUESS) return false;
  const nonEnglish = letters.filter((letter) => !/[A-Za-z]/.test(letter)).length;
  return nonEnglish / letters.length > MAX_NON_ENGLISH_LETTER_SHARE;
}

const DEFAULT_FILE_NAME = 'cv.pdf';

/** The name to show back to the user: no folders, no control characters, not too long. */
export function cleanFileName(name: string): string {
  const base = name.split(/[/\\]/).at(-1) ?? '';
  const clean = base
    .replace(CONTROL_CHARACTERS, '')
    .replace(/[\n\t]/g, ' ')
    .trim();
  return clean.slice(0, CV_LIMITS.fileNameMaxChars) || DEFAULT_FILE_NAME;
}
