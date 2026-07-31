'use client';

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
    return <span role="status">Hesap durumu yükleniyor…</span>;
  }

  if (status === 'authenticated') {
    return (
      <div className="flex items-center gap-2">
        <span className="max-w-40 truncate text-sm font-bold text-ink" title={undefined}>
          {email ? maskEmail(email) : 'Hesabım'}
        </span>
        <button
          className="min-h-12 rounded-2xl border border-ink/15 bg-white px-3 text-sm font-extrabold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
          onClick={onSignOut}
          type="button"
        >
          Çıkış yap
        </button>
      </div>
    );
  }

  if (status === 'unavailable') {
    return <span role="status">Kimlik doğrulama şu anda kullanılamıyor.</span>;
  }

  return (
    <button
      className="min-h-12 rounded-2xl bg-ink px-4 text-sm font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
      onClick={onSignIn}
      type="button"
    >
      Giriş yap
    </button>
  );
}
