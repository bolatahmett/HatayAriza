'use client';

import type { User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  clearPendingAuthIntent,
  consumeAuthReturnError,
  consumePendingAuthIntent,
  savePendingAuthIntent,
} from '@/lib/auth-intent';
import type {
  AuthProviderName,
  PendingAuthIntent,
} from '@/lib/auth-intent';
import { clearReportDraft } from '@/lib/report-draft-session';
import { supabase } from '@/lib/supabase';

export type AuthStatus =
  | 'loading'
  | 'anonymous'
  | 'authenticated'
  | 'unavailable';

export type AuthContextValue = {
  status: AuthStatus;
  user: Pick<User, 'id' | 'email'> | null;
  authReturnFailed: boolean;
  signIn: (
    provider: AuthProviderName,
    intent?: PendingAuthIntent,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  consumePendingIntent: () => PendingAuthIntent | null;
  clearAuthReturnError: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_UNAVAILABLE_MESSAGE =
  'Kimlik doğrulama şu anda kullanılamıyor.';

function publicUser(user: User | undefined): Pick<User, 'id' | 'email'> | null {
  return user ? { id: user.id, email: user.email } : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    supabase ? 'loading' : 'unavailable',
  );
  const [user, setUser] = useState<Pick<User, 'id' | 'email'> | null>(null);
  const [authReturnFailed, setAuthReturnFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const failed = consumeAuthReturnError(window.sessionStorage);
    queueMicrotask(() => {
      if (active) setAuthReturnFailed(failed);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    let authEventSeen = false;
    const applyUser = (nextUser: User | undefined) => {
      if (!active) return;
      setUser(publicUser(nextUser));
      setStatus(nextUser ? 'authenticated' : 'anonymous');
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (!authEventSeen) applyUser(data.session?.user);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      authEventSeen = true;
      applyUser(session?.user);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(
    async (provider: AuthProviderName, intent?: PendingAuthIntent) => {
      if (!supabase) throw new Error(AUTH_UNAVAILABLE_MESSAGE);

      if (intent) savePendingAuthIntent(window.sessionStorage, intent);

      let error: Error | null;
      try {
        ({ error } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: `${window.location.origin}/auth/callback?next=%2F`,
          },
        }));
      } catch (cause) {
        clearPendingAuthIntent(window.sessionStorage);
        throw cause;
      }

      if (error) {
        clearPendingAuthIntent(window.sessionStorage);
        throw error;
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      if (supabase) await supabase.auth.signOut();
    } finally {
      clearPendingAuthIntent(window.sessionStorage);
      clearReportDraft(window.sessionStorage);
    }
  }, []);

  const consumePendingIntent = useCallback(
    () => consumePendingAuthIntent(window.sessionStorage),
    [],
  );
  const clearAuthReturnError = useCallback(() => {
    setAuthReturnFailed(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      authReturnFailed,
      signIn,
      signOut,
      consumePendingIntent,
      clearAuthReturnError,
    }),
    [
      authReturnFailed,
      clearAuthReturnError,
      consumePendingIntent,
      signIn,
      signOut,
      status,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.');
  return value;
}
