import { describe, expect, it } from 'vitest';

import { isBulletFromCv, normaliseForMatch } from './bullet-match.js';

const cv = '• Built APIs for the sales\nsystem.\n- Maintained the React dashboard (40 agents)';

describe('isBulletFromCv', () => {
  it('normalises case, bullet signs, punctuation and line breaks', () => {
    expect(normaliseForMatch('• Built APIs,\n for SALES!')).toBe('built apis for sales');
  });

  it('finds a bullet split across lines in the PDF text', () => {
    expect(isBulletFromCv('Built APIs for the sales system', cv)).toBe(true);
  });

  it('accepts a bullet with small changes', () => {
    expect(isBulletFromCv('Maintained the React dashboard for 40 agents', cv)).toBe(true);
  });

  it('rejects a bullet that is not in the CV', () => {
    expect(isBulletFromCv('Led a team of 12 engineers at Google', cv)).toBe(false);
    expect(isBulletFromCv('   ', cv)).toBe(false);
  });
});
