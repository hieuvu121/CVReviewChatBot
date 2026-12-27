import * as z from 'zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearSession, sessionItem } from '../session-store';

const item = sessionItem('test', z.object({ name: z.string().trim() }));

describe('session store', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads back what it wrote, validated', () => {
    expect(item.write({ name: 'Alex' })).toBe(true);

    expect(item.read()).toEqual({ name: 'Alex' });
    expect(sessionStorage.getItem('cv-review:test')).toBe('{"name":"Alex"}');
  });

  it('returns undefined when nothing is stored', () => {
    expect(item.read()).toBeUndefined();
  });

  it.each([['{"name":42}'], ['not json']])('drops stored data that is invalid: %s', (raw) => {
    sessionStorage.setItem('cv-review:test', raw);

    expect(item.read()).toBeUndefined();
    expect(sessionStorage.getItem('cv-review:test')).toBeNull();
  });

  it('keeps working when storage is blocked', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(item.write({ name: 'Alex' })).toBe(false);
    expect(item.read()).toBeUndefined();
    expect(() => item.remove()).not.toThrow();
    expect(() => clearSession()).not.toThrow();
  });

  it('reports a full storage without logging the value', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(item.write({ name: 'Secret CV text' })).toBe(false);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('Secret CV text');
  });

  it('clears only this app keys on start over', () => {
    item.write({ name: 'Alex' });
    sessionStorage.setItem('other-app', 'keep');

    clearSession();

    expect(sessionStorage.getItem('cv-review:test')).toBeNull();
    expect(sessionStorage.getItem('other-app')).toBe('keep');
  });
});
