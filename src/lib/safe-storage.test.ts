import { beforeEach, describe, expect, it } from 'vitest';
import { readStorageJson, writeStorageJson } from '@/lib/safe-storage';

describe('safe storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns the fallback for malformed JSON', () => {
    localStorage.setItem('broken', '{not-json');

    expect(readStorageJson(localStorage, 'broken', [])).toEqual([]);
  });

  it('can validate parsed values before returning them', () => {
    localStorage.setItem('wrong-shape', JSON.stringify({ value: 1 }));

    expect(
      readStorageJson<string[]>(
        localStorage,
        'wrong-shape',
        [],
        Array.isArray,
      ),
    ).toEqual([]);
  });

  it('writes JSON and absorbs storage access errors', () => {
    expect(() =>
      writeStorageJson(localStorage, 'value', { ok: true }),
    ).not.toThrow();
    expect(JSON.parse(localStorage.getItem('value') ?? '{}')).toEqual({
      ok: true,
    });

    const blockedStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };

    expect(readStorageJson(blockedStorage, 'value', 'fallback')).toBe(
      'fallback',
    );
    expect(() =>
      writeStorageJson(blockedStorage, 'value', { ok: true }),
    ).not.toThrow();
  });
});
