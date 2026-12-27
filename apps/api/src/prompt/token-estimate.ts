/**
 * A rough token count for English text, without a tokenizer dependency (F4 4.6):
 * about 4 characters per token, plus a 10% margin so the estimate errs high.
 */
export function estimateTokens(text: string): number {
  // × 11 / 40 is (÷ 4) × 1.1 in whole numbers: `(400 / 4) * 1.1` gives 110.00000000000001.
  return Math.ceil((text.length * 11) / 40);
}
