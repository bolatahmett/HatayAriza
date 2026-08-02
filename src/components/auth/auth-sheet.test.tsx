import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthSheet } from '@/components/auth/auth-sheet';

const intent = { kind: 'report' as const, createdAt: 1 };

describe('AuthSheet', () => {
  it('offers only Google sign-in with the privacy explanation', async () => {
    const user = userEvent.setup();
    const onProvider = vi.fn();

    render(
      <AuthSheet
        error={null}
        intent={intent}
        onOpenChange={vi.fn()}
        onProvider={onProvider}
        open
        pendingProvider={null}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
    expect(screen.getByText(/e-posta adresiniz hesap güvenliği/i)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Apple ile/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));
    expect(onProvider).toHaveBeenCalledTimes(1);
    expect(onProvider).toHaveBeenCalledWith('google');
  });

  it('disables Google while sign-in is pending', () => {
    render(
      <AuthSheet
        error={null}
        intent={intent}
        onOpenChange={vi.fn()}
        onProvider={vi.fn()}
        open
        pendingProvider="google"
      />,
    );

    expect(screen.getByRole('button', { name: 'Google ile bağlanılıyor…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Apple ile/ })).not.toBeInTheDocument();
  });

  it('closes through its close button and announces an error', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    render(
      <AuthSheet
        error="Giriş başlatılamadı. Lütfen tekrar deneyin."
        intent={intent}
        onOpenChange={onOpenChange}
        onProvider={vi.fn()}
        open
        pendingProvider={null}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Giriş başlatılamadı. Lütfen tekrar deneyin.',
    );
  });
});
