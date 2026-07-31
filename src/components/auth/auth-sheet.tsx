'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { Apple, Chrome, LoaderCircle, X } from 'lucide-react';
import type { AuthProviderName, PendingAuthIntent } from '@/lib/auth-intent';

type AuthSheetProps = {
  open: boolean;
  intent: PendingAuthIntent;
  pendingProvider: AuthProviderName | null;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onProvider: (provider: AuthProviderName) => void;
};

const providerCopy: Record<AuthProviderName, { idle: string; pending: string }> = {
  google: { idle: 'Google ile devam et', pending: 'Google ile bağlanılıyor…' },
  apple: { idle: 'Apple ile devam et', pending: 'Apple ile bağlanılıyor…' },
};

export function AuthSheet({
  open,
  intent,
  pendingProvider,
  error,
  onOpenChange,
  onProvider,
}: AuthSheetProps) {
  const disabled = pendingProvider !== null;

  return (
    <Dialog.Root onOpenChange={onOpenChange} open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-ink/45 backdrop-blur-[2px]" />
        <Dialog.Content
          data-intent={intent.kind}
          className="safe-bottom fixed inset-x-0 bottom-0 z-[70] max-h-[92dvh] overflow-y-auto rounded-t-[1.75rem] border border-b-0 border-ink/10 bg-paper p-5 shadow-[0_-24px_70px_-30px_rgba(16,33,59,0.7)] focus:outline-none md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[min(92vw,30rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[1.75rem] md:border md:p-6"
        >
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink/15 md:hidden" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-xl font-extrabold tracking-[-0.035em] text-ink">
                Giriş yap
              </Dialog.Title>
              <Dialog.Description className="mt-1.5 text-sm leading-5 text-ink/60">
                Arıza bildirmek ve mevcut bir arızayı doğrulamak için hesabınızı doğrulayın.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="Kapat"
                className="grid min-h-12 min-w-12 shrink-0 place-items-center rounded-full border border-ink/10 bg-white text-ink/60 transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
                disabled={disabled}
                type="button"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </Dialog.Close>
          </div>

          <p className="mt-5 text-sm leading-6 text-ink/65">
            E-posta adresiniz hesap güvenliği, kötüye kullanımı önleme ve yanlış bildirimleri inceleme amacıyla saklanır; haritada paylaşılmaz.
          </p>

          {error ? (
            <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-800" role="alert">
              {error}
            </p>
          ) : null}

          <div className="mt-6 grid gap-3">
            {(['google', 'apple'] as const).map((provider) => {
              const isPending = pendingProvider === provider;
              const Icon = provider === 'google' ? Chrome : Apple;
              return (
                <button
                  className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-ink/15 bg-white px-4 text-sm font-extrabold text-ink transition hover:bg-ink/[0.03] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
                  disabled={disabled}
                  key={provider}
                  onClick={() => onProvider(provider)}
                  type="button"
                >
                  {isPending ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Icon aria-hidden="true" className="size-5" />
                  )}
                  {isPending ? providerCopy[provider].pending : providerCopy[provider].idle}
                </button>
              );
            })}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
