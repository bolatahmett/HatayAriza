import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthCallback } from '@/components/auth/auth-callback';

const mocks = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  saveAuthReturnError: vi.fn(),
  clearPendingAuthIntent: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      exchangeCodeForSession: mocks.exchangeCodeForSession,
    },
  },
}));

vi.mock('@/lib/auth-intent', () => ({
  saveAuthReturnError: mocks.saveAuthReturnError,
  clearPendingAuthIntent: mocks.clearPendingAuthIntent,
}));

const replace = vi.fn();

function useCallbackUrl(url: string) {
  const browserWindow = globalThis.window;
  const callbackLocation = {
    ...browserWindow.location,
    search: new URL(url).search,
    replace,
  };

  vi.stubGlobal(
    'window',
    new Proxy(browserWindow, {
      get(target, property) {
        if (property === 'location') return callbackLocation;
        return Reflect.get(target, property, target);
      },
    }),
  );
}

describe('AuthCallback', () => {
  beforeEach(() => {
    replace.mockReset();
    mocks.exchangeCodeForSession
      .mockReset()
      .mockResolvedValue({ data: {}, error: null });
    mocks.saveAuthReturnError.mockReset();
    mocks.clearPendingAuthIntent.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exchanges the PKCE code and returns to the root page', async () => {
    useCallbackUrl('http://localhost:3000/auth/callback?code=oauth-code&next=%2F');

    render(<AuthCallback />);

    expect(screen.getByRole('status')).toHaveTextContent('Giriş tamamlanıyor…');
    await waitFor(() => {
      expect(mocks.exchangeCodeForSession).toHaveBeenCalledWith('oauth-code');
      expect(replace).toHaveBeenCalledWith('/');
    });
    expect(mocks.saveAuthReturnError).not.toHaveBeenCalled();
  });

  it('records a missing code, clears pending intent, and returns to root', async () => {
    useCallbackUrl('http://localhost:3000/auth/callback?next=%2F');

    render(<AuthCallback />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(mocks.saveAuthReturnError).toHaveBeenCalledWith(sessionStorage);
    expect(mocks.clearPendingAuthIntent).toHaveBeenCalledWith(sessionStorage);
  });

  it('records a failed exchange, clears pending intent, and returns to root', async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null },
      error: new Error('exchange failed'),
    });
    useCallbackUrl('http://localhost:3000/auth/callback?code=oauth-code&next=%2F');

    render(<AuthCallback />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(mocks.saveAuthReturnError).toHaveBeenCalledWith(sessionStorage);
    expect(mocks.clearPendingAuthIntent).toHaveBeenCalledWith(sessionStorage);
  });

  it('ignores a malicious next target and still returns only to root', async () => {
    useCallbackUrl(
      'http://localhost:3000/auth/callback?code=oauth-code&next=https%3A%2F%2Fattacker.example',
    );

    render(<AuthCallback />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(replace).not.toHaveBeenCalledWith('https://attacker.example');
  });
});
