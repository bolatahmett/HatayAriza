'use client';

import { CircleOff, LoaderCircle, LogOut, UserRound } from 'lucide-react';
import type { AuthStatus } from '@/components/auth/auth-provider';

type AccountControlProps = {
  status: AuthStatus;
  email: string | null | undefined;
  onSignIn: () => void;
  onSignOut: () => void;
};

export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0 || at === email.length - 1) return 'Hesabım';

  return `${email[0]}***${email.slice(at)}`;
}

export function AccountControl({
  status,
  email,
  onSignIn,
  onSignOut,
}: AccountControlProps) {
  if (status === 'loading') {
    return (
      <span
        aria-label="Hesap durumu yükleniyor"
        className="flex min-h-11 items-center gap-2 rounded-full border border-ink/10 bg-paper/95 px-3 text-sm font-bold text-ink shadow-civic backdrop-blur"
        role="status"
      >
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-teal" />
        Hesap
      </span>
    );
  }

  if (status === 'authenticated') {
    return (
      <div className="flex min-h-11 max-w-[min(18rem,calc(100vw-1.5rem))] items-center gap-1 rounded-full border border-ink/10 bg-paper/95 p-1 pl-2.5 shadow-civic backdrop-blur">
        <UserRound aria-hidden="true" className="size-4 shrink-0 text-teal" />
        <span className="min-w-0 max-w-36 flex-1 truncate px-1 text-xs font-bold text-ink sm:text-sm" title={undefined}>
          {email ? maskEmail(email) : 'Hesabım'}
        </span>
        <button
          className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink px-2.5 text-xs font-extrabold text-white transition hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
          onClick={onSignOut}
          type="button"
        >
          <LogOut aria-hidden="true" className="size-3.5" />
          Çıkış yap
        </button>
      </div>
    );
  }

  if (status === 'unavailable') {
    return (
      <span
        aria-label="Kimlik doğrulama şu anda kullanılamıyor"
        className="flex min-h-11 items-center gap-2 rounded-full border border-ink/10 bg-paper/95 px-3 text-xs font-bold text-ink/65 shadow-civic backdrop-blur"
        role="status"
      >
        <CircleOff aria-hidden="true" className="size-4 text-terracotta" />
        Giriş yok
      </span>
    );
  }

  return (
    <button
      className="flex min-h-11 items-center gap-2 rounded-full bg-ink px-4 text-sm font-extrabold text-white shadow-civic transition hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
      onClick={onSignIn}
      type="button"
    >
      <UserRound aria-hidden="true" className="size-4" />
      Giriş yap
    </button>
  );
}
