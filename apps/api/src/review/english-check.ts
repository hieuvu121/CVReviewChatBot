import { isLikelyNonEnglish } from '../cv/cv-text.js';

/** Common English function words. */
const ENGLISH = new Set(
  'the and of to in for is are with your you this that by as at be or from it an more each was were will can has have not but which their our its into than'.split(
    ' ',
  ),
);

/**
 * Function words of other languages written in Latin letters, where the accent heuristic
 * misses: French, Spanish, German, Portuguese, Italian. Words that are also English are left out.
 */
const OTHER = new Set(
  'le la les des du et est une un pour dans avec que qui pas sur au aux ce cette sont el los las del y es una para con por como su sus der das und ist nicht mit für ein eine auf den von zu dem sich o os da do em uma não il di che gli della per sono'.split(
    ' ',
  ),
);

const MIN_FUNCTION_WORDS = 5;

/**
 * Whether text is English: the review the AI wrote (F2-F5 design → 2, step 4) and the uploaded
 * CV, where it is only a warning (F1). Two signals: many letters
 * outside A–Z (Vietnamese, Cyrillic, CJK…), or more foreign function words than English ones.
 */
export function looksEnglish(text: string): boolean {
  if (isLikelyNonEnglish(text)) return false;
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const english = words.filter((word) => ENGLISH.has(word)).length;
  const other = words.filter((word) => OTHER.has(word)).length;
  if (english + other < MIN_FUNCTION_WORDS) return true;
  return english >= other;
}
