import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session } from '@supabase/supabase-js';
import { useState } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RootLayout from '@/app/layout';
import { AuthProvider, useAuth } from '@/components/auth/auth-provider';
import {
  consumePendingAuthIntent,
  savePendingAuthIntent,
} from '@/lib/auth-intent';
import {
  consumeReportDraft,
  saveReportDraft,
} from '@/lib/report-draft-session';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
      signInWithOAuth: mocks.signInWithOAuth,
      signOut: mocks.signOut,
    },
  },
}));

function Probe() {
  const auth = useAuth();
  const [signInError, setSignInError] = useState('');

  return (
    <div>
      <span data-testid="status">{auth.status}</span>
      <span data-testid="email">{auth.user?.email ?? ''}</span>
      <span data-testid="user-keys">
        {auth.user ? Object.keys(auth.user).sort().join(',') : ''}
      </span>
      <button
        onClick={() =>
          void auth.signIn('google', { kind: 'report', createdAt: 1_000 })
        }
        type="button"
      >
        Google ile gir
      </button>
      <button
        onClick={() =>
          void auth
            .signIn('apple', { kind: 'confirm', reportId: 'report-1', createdAt: 2_000 })
            .catch((error: unknown) =>
              setSignInError(error instanceof Error ? error.message : 'unknown'),
            )
        }
        type="button"
      >
        Hatalı Apple girişi
      </button>
      {signInError ? <p role="alert">{signInError}</p> : null}
      <button onClick={() => void auth.signOut()} type="button">
        Çıkış yap
      </button>
    </div>
  );
}

function sessionFor(email: string): Session {
  return {
    access_token: 'provider-token-must-not-leak',
    refresh_token: 'refresh-token-must-not-leak',
    expires_in: 3_600,
    token_type: 'bearer',
    user: {
      id: 'user-1',
      email,
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-07-31T00:00:00.000Z',
    },
  } as Session;
}

describe('AuthProvider', () => {
  let emitAuthChange: (session: Session | null) => void;
  const unsubscribe = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    emitAuthChange = () => undefined;
    unsubscribe.mockReset();
    mocks.getSession.mockReset();
    mocks.onAuthStateChange.mockReset().mockImplementation((callback) => {
      emitAuthChange = (session) => callback('SIGNED_IN', session);
      return { data: { subscription: { unsubscribe } } };
    });
    mocks.signInWithOAuth.mockReset().mockResolvedValue({ data: {}, error: null });
    mocks.signOut.mockReset().mockResolvedValue({ error: null });
  });

  it('stays loading until the initial session resolves, then exposes only user identity', async () => {
    let resolveSession!: (value: { data: { session: Session } }) => void;
    mocks.getSession.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('loading');

    resolveSession({ data: { session: sessionFor('citizen@example.com') } });

    expect(await screen.findByTestId('status')).toHaveTextContent(
      'authenticated',
    );
    expect(screen.getByTestId('email')).toHaveTextContent(
      'citizen@example.com',
    );
    expect(screen.getByTestId('user-keys')).toHaveTextContent('email,id');
    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.onAuthStateChange).toHaveBeenCalledTimes(1);
  });

  it('keeps a newer auth event when the initial session resolves later', async () => {
    let resolveSession!: (value: { data: { session: Session } }) => void;
    mocks.getSession.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    act(() => emitAuthChange(null));
    expect(screen.getByTestId('status')).toHaveTextContent('anonymous');

    await act(async () => {
      resolveSession({ data: { session: sessionFor('stale@example.com') } });
      await Promise.resolve();
    });

    expect(screen.getByTestId('status')).toHaveTextContent('anonymous');
    expect(screen.getByTestId('email')).toBeEmptyDOMElement();
  });

  it('stores the intent before starting Google OAuth with a root-only callback', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    mocks.signInWithOAuth.mockImplementation(async () => {
      expect(consumePendingAuthIntent(sessionStorage, 1_000)).toEqual({
        kind: 'report',
        createdAt: 1_000,
      });
      return { data: {}, error: null };
    });
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText('anonymous');

    await user.click(screen.getByRole('button', { name: 'Google ile gir' }));

    expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: 'http://localhost:3000/auth/callback?next=%2F' },
    });
  });

  it('clears the persisted intent when OAuth rejects before returning a result', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    mocks.signInWithOAuth.mockRejectedValue(new Error('OAuth ağına ulaşılamadı'));
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText('anonymous');

    await user.click(screen.getByRole('button', { name: 'Hatalı Apple girişi' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'OAuth ağına ulaşılamadı',
    );
    expect(consumePendingAuthIntent(sessionStorage, 2_000)).toBeNull();
  });

  it('clears pending intent and the report draft when auth state signs out', async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: sessionFor('citizen@example.com') },
    });
    savePendingAuthIntent(sessionStorage, { kind: 'report', createdAt: 1_000 });
    saveReportDraft(sessionStorage, {
      incidentType: 'Road',
      description: 'Köprü girişinde çukur',
      location: { lng: 36.2, lat: 36.2 },
      hadPhoto: false,
      createdAt: 1_000,
    });
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText('authenticated');

    await user.click(screen.getByRole('button', { name: 'Çıkış yap' }));
    emitAuthChange(null);

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('anonymous'),
    );
    expect(screen.getByTestId('email')).toBeEmptyDOMElement();
    expect(consumePendingAuthIntent(sessionStorage, 1_000)).toBeNull();
    expect(consumeReportDraft(sessionStorage, 1_000)).toBeNull();
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes from auth changes on unmount', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    const view = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText('anonymous');

    view.unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('makes auth context available to application children', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    const root = RootLayout({ children: <Probe /> }) as ReactElement<{
      children: ReactElement<{ children: ReactNode }>;
    }>;
    const body = root.props.children;

    render(<>{body.props.children}</>);

    expect(await screen.findByTestId('status')).toHaveTextContent('anonymous');
  });

  it('renders safely during server pre-rendering without browser storage', () => {
    vi.stubGlobal('window', undefined);

    try {
      expect(() =>
        renderToString(
          <AuthProvider>
            <p>HatayArıza</p>
          </AuthProvider>,
        ),
      ).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
