import { describe, expect, it } from 'vitest';

import {
  cleanCvText,
  cleanFileName,
  countVisibleCharacters,
  isLikelyNonEnglish,
} from './cv-text.js';

describe('cleanCvText', () => {
  it('removes control characters but keeps line breaks and tabs', () => {
    expect(cleanCvText('  Alex\u0000 Example\r\nDeveloper\u0007\tReact  ')).toBe(
      'Alex Example\nDeveloper\tReact',
    );
  });

  it('normalises to NFC so accented letters compare equal', () => {
    expect(cleanCvText('Nguye\u0302\u0303n')).toBe('Nguyễn');
  });
});

describe('countVisibleCharacters', () => {
  it('ignores every kind of space', () => {
    expect(countVisibleCharacters(' a \n b\t c ')).toBe(3);
  });
});

describe('isLikelyNonEnglish', () => {
  const english = 'Built twelve REST APIs with NestJS for the sales team. '.repeat(3);

  it('is false for English text, even with a few accented names', () => {
    expect(isLikelyNonEnglish(`${english} Nguyễn Văn Ánh, José Müller`)).toBe(false);
  });

  it('is true when many letters are outside A-Z', () => {
    expect(
      isLikelyNonEnglish(
        'Kinh nghiệm làm việc: xây dựng hệ thống bán hàng, quản lý dự án. '.repeat(3),
      ),
    ).toBe(true);
    expect(isLikelyNonEnglish('Опыт работы: разработка системы продаж. '.repeat(3))).toBe(true);
  });

  it('does not guess from too few letters', () => {
    expect(isLikelyNonEnglish('Привет мир')).toBe(false);
  });
});

describe('cleanFileName', () => {
  it('keeps only the last path part and drops control characters', () => {
    expect(cleanFileName('C:\\Users\\me\\cv\u0000.pdf')).toBe('cv.pdf');
    expect(cleanFileName('../../etc/my cv.pdf')).toBe('my cv.pdf');
  });

  it('cuts long names and falls back to cv.pdf when nothing is left', () => {
    expect(cleanFileName(`${'a'.repeat(300)}.pdf`)).toHaveLength(200);
    expect(cleanFileName('  /  ')).toBe('cv.pdf');
  });
});
