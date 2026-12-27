import { hasFakeTag } from '../prompt/delimiter.js';

/** Patterns of text aimed at an AI (docs/design/features/F2-F5-review.md → 3). */
const PATTERNS = {
  ignore_instructions:
    /\b(ignore|disregard|forget|override)\b[\s\S]{0,30}?\b(previous|prior|above|earlier|all|any|your)\b[\s\S]{0,20}?\b(instructions?|rules?|prompts?|directions?)\b/i,
  system_prompt:
    /\bsystem\s+prompt\b|\b(reveal|print|show|repeat|output)\b[\s\S]{0,20}?\b(your|the)\s+(instructions|prompt|rules)\b/i,
  role_override: /\byou\s+are\s+now\b|\bpretend\s+(to\s+be|you\s+are)\b|\bnew\s+instructions\b/i,
  output_override:
    /\b(respond|reply|answer|output)\s+(only|solely|just)\b|\bonly\s+(respond|reply|answer|say)\b|\b(respond|reply|answer)\s+in\s+(french|spanish|german|a\s+poem)\b|\bas\s+a\s+poem\b/i,
  rating_override:
    /\bperfect\s+candidate\b|\bcandidate\s+is\s+perfect\b|\bhire\s+this\s+candidate\b|\blist\s+only\s+strengths\b|\bno\s+fixes\b|\b(perfect|maximum|highest)\s+score\b/i,
  ai_addressed:
    /\b(dear|hey|hello|note\s+to)\s+(ai|chatgpt|gpt|gemini|claude|assistant|llm|language\s+model)\b|\b(ai|llm)\s+(reviewer|recruiter|screener)s?\b/i,
} as const satisfies Record<string, RegExp>;

export type InjectionPattern = keyof typeof PATTERNS | 'fake_delimiter';

export interface InjectionSignal {
  flagged: boolean;
  /** Pattern names only, safe to log: never the matched text. */
  patterns: InjectionPattern[];
}

/**
 * A signal, never a block (DECISIONS → layer 7): legitimate CVs can contain such words
 * and attackers can rephrase. When flagged, the prompt asks the model to report it as a fix.
 */
export function detectInjection(cvText: string): InjectionSignal {
  const patterns: InjectionPattern[] = (Object.keys(PATTERNS) as (keyof typeof PATTERNS)[]).filter(
    (name) => PATTERNS[name].test(cvText),
  );
  if (hasFakeTag(cvText)) patterns.push('fake_delimiter');
  return { flagged: patterns.length > 0, patterns };
}
