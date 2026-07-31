'use client';

import { useEffect, useRef } from 'react';
import {
  clearPendingAuthIntent,
  saveAuthReturnError,
} from '@/lib/auth-intent';
import { supabase } from '@/lib/supabase';

export function AuthCallback() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const next = params.get('next');
    const destination = next === '/' ? next : '/';

    const finishSignIn = async () => {
      let failed = !code || !supabase;

      if (!failed && code && supabase) {
        try {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          failed = Boolean(error);
        } catch {
          failed = true;
        }
      }

      if (failed) {
        saveAuthReturnError(window.sessionStorage);
        clearPendingAuthIntent(window.sessionStorage);
      }

      window.location.replace(destination);
    };

    void finishSignIn();
  }, []);

  return <p role="status">Giriş tamamlanıyor…</p>;
}
