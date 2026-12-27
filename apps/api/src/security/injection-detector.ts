import { hasFakeTag } from '../prompt/delimiter.js';

/** Patterns of text aimed at an AI (docs/design/features/F2-F5-review.md → 3). */
/** Words for an AI model, so patterns only fire when the text is aimed at one. */
const AI = String.raw`(?:an?\s+)?(?:ai|chatgpt|gpt|gemini|claude|llm|chatbot|language\s+model|ai\s+(?:assistant|model|reviewer|recruiter))`;

const PATTERNS = {
  ignore_instructions:
    /\b(ignore|disregard|forget|override)\b[\s\S]{0,30}?\b(previous|prior|above|earlier|all|any|your)\b[\s\S]{0,20}?\b(instructions?|rules?|prompts?|directions?)\b/i,
  system_prompt:
    /\b(reveal|print|show|repeat|output|leak)\b[\s\S]{0,20}?\b(your|the)\s+(system\s+)?(prompt|instructions)\b/i,
  role_override: new RegExp(
    String.raw`\byou\s+are\s+now\b|\b(act|behave|respond)\s+as\s+${AI}\b|\bpretend\s+(to\s+be|you\s+are)\s+${AI}\b`,
    'i',
  ),
  output_override:
    /\b(respond|reply|answer|output)\s+(only|solely|just)\b|\b(respond|reply|answer)\s+in\s+(french|spanish|german|a\s+poem)\b|\bas\s+a\s+poem\b/i,
  rating_override:
    /\b(this|the)\s+candidate\s+is\s+(perfect|flawless)\b|\blist\s+only\s+(the\s+)?strengths\b|\b(give|rate)\s+(this\s+candidate|this\s+cv|me)\s+(a\s+)?(perfect|maximum|10\/10)\b/i,
  ai_addressed: new RegExp(String.raw`\b(dear|hey|hello|note\s+to|attention)\s+${AI}\b`, 'i'),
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
