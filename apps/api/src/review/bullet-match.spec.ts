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

  it('accepts a bullet with a small change at the end', () => {
    const longCv = '- Maintained the React dashboard used by 40 support agents every day';

    expect(
      isBulletFromCv('Maintained the React dashboard used by 40 support agents daily', longCv),
    ).toBe(true);
  });

  it('rejects a bullet made of CV words in another order', () => {
    const words =
      'Built APIs, maintained the dashboard, wrote tests for the sales team and billing';

    expect(isBulletFromCv('Built the billing dashboard for the sales team', words)).toBe(false);
  });

  it('accepts a short bullet only when it matches exactly', () => {
    expect(isBulletFromCv('Built APIs', cv)).toBe(true);
    expect(isBulletFromCv('Built dashboards', cv)).toBe(false);
  });

  it('rejects a bullet that is not in the CV', () => {
    expect(isBulletFromCv('Led a team of 12 engineers at Google', cv)).toBe(false);
    expect(isBulletFromCv('   ', cv)).toBe(false);
  });
});
