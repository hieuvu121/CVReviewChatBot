import { LIMITS } from '@cv-review/shared';
import { describe, expect, it } from 'vitest';

import { checkFile, formatFileSize } from '../file-checks';

function file(name: string, type: string, size: number): File {
  const result = new File(['x'], name, { type });
  Object.defineProperty(result, 'size', { value: size });
  return result;
}

describe('checkFile', () => {
  it('accepts a PDF by type or by name', () => {
    expect(checkFile(file('cv.pdf', 'application/pdf', 1000))).toBeUndefined();
    expect(checkFile(file('CV.PDF', '', 1000))).toBeUndefined();
  });

  it('rejects another file type', () => {
    expect(checkFile(file('cv.docx', 'application/msword', 1000))?.type).toBe('unsupported_file');
  });

  it('rejects a file over 4 MB and an empty file', () => {
    expect(checkFile(file('cv.pdf', 'application/pdf', LIMITS.cvFileMaxBytes + 1))?.type).toBe(
      'file_too_large',
    );
    expect(checkFile(file('cv.pdf', 'application/pdf', LIMITS.cvFileMaxBytes))).toBeUndefined();
    expect(checkFile(file('cv.pdf', 'application/pdf', 0))?.message).toMatch(/empty/);
  });
});

describe('formatFileSize', () => {
  it.each([
    [512, '512 B'],
    [245_760, '240 KB'],
    [1_468_006, '1.4 MB'],
  ])('%i bytes → %s', (bytes, text) => {
    expect(formatFileSize(bytes)).toBe(text);
  });
});
