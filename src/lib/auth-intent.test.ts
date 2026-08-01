import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeAuthReturnError,
  consumePendingAuthIntent,
  saveAuthReturnError,
  savePendingAuthIntent,
} from '@/lib/auth-intent';

describe('pending auth intent', () => {
  beforeEach(() => sessionStorage.clear());

  it('consumes a valid intent only once', () => {
    savePendingAuthIntent(sessionStorage, {
      kind: 'confirm',
      reportId: 'report-1',
      createdAt: 1_000,
    });

    expect(consumePendingAuthIntent(sessionStorage, 1_500)).toEqual({
      kind: 'confirm',
      reportId: 'report-1',
      createdAt: 1_000,
    });
    expect(consumePendingAuthIntent(sessionStorage, 1_500)).toBeNull();
  });

  it('drops malformed and older-than-ten-minute intents', () => {
    sessionStorage.setItem('hatayariza-auth-intent-v1', '{broken');
    expect(consumePendingAuthIntent(sessionStorage, 2_000)).toBeNull();

    savePendingAuthIntent(sessionStorage, { kind: 'report', createdAt: 1_000 });
    expect(consumePendingAuthIntent(sessionStorage, 601_001)).toBeNull();
  });

  it('returns an auth callback error once', () => {
    saveAuthReturnError(sessionStorage);

    expect(consumeAuthReturnError(sessionStorage)).toBe(true);
    expect(consumeAuthReturnError(sessionStorage)).toBe(false);
  });

  it('round-trips a non-action account sign-in without turning it into reporting', () => {
    savePendingAuthIntent(sessionStorage, {
      kind: 'account',
      createdAt: 1_000,
    });

    expect(consumePendingAuthIntent(sessionStorage, 1_500)).toEqual({
      kind: 'account',
      createdAt: 1_000,
    });
  });
});
