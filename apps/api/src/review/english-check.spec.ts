import { describe, expect, it } from 'vitest';

import { looksEnglish } from './english-check.js';

describe('looksEnglish', () => {
  it('accepts English, with names from other languages', () => {
    expect(
      looksEnglish('Add a number to each bullet. Your work with Nguyễn Văn Ánh and José is clear.'),
    ).toBe(true);
  });

  it.each([
    ['French', 'Ajoutez des résultats à chaque point et une phrase pour le poste.'],
    ['Spanish', 'Añade resultados a cada punto y una frase para el puesto que buscas.'],
    [
      'German',
      'Fügen Sie jedem Punkt ein Ergebnis und eine Zeile für die Stelle hinzu, das ist gut.',
    ],
    [
      'Vietnamese',
      'Thêm kết quả cụ thể cho mỗi gạch đầu dòng và một câu tóm tắt về vị trí bạn muốn.',
    ],
  ])('rejects %s', (_language, text) => {
    expect(looksEnglish(text)).toBe(false);
  });

  it('does not judge text with too few function words', () => {
    expect(looksEnglish('React, NestJS, Docker')).toBe(true);
  });
});
