import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountControl } from '@/components/auth/account-control';

describe('AccountControl', () => {
  it('offers sign-in to anonymous visitors', () => {
    render(
      <AccountControl
        email={null}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        status="anonymous"
      />,
    );

    expect(screen.getByRole('button', { name: 'Giriş yap' })).toBeVisible();
  });

  it('renders a non-interactive loading state', () => {
    render(
      <AccountControl
        email={null}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        status="loading"
      />,
    );

    expect(
      screen.getByRole('status', { name: 'Hesap durumu yükleniyor' }),
    ).toHaveTextContent('Hesap');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps an unavailable account state compact and accessible', () => {
    render(
      <AccountControl
        email={null}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        status="unavailable"
      />,
    );

    expect(
      screen.getByRole('status', {
        name: 'Kimlik doğrulama şu anda kullanılamıyor',
      }),
    ).toHaveTextContent('Giriş yok');
  });

  it('masks authenticated email and signs out without exposing it', async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn();
    const email = 'ahmet@example.com';

    render(
      <AccountControl
        email={email}
        onSignIn={vi.fn()}
        onSignOut={onSignOut}
        status="authenticated"
      />,
    );

    expect(screen.getByText('a***@example.com')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeVisible();
    expect(screen.queryByText(email)).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(email);
    await user.click(screen.getByRole('button', { name: 'Çıkış yap' }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('masks Apple relay email and falls back when it is absent', () => {
    const { rerender } = render(
      <AccountControl
        email="user@privaterelay.appleid.com"
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        status="authenticated"
      />,
    );
    expect(screen.getByText('u***@privaterelay.appleid.com')).toBeVisible();

    rerender(
      <AccountControl
        email={null}
        onSignIn={vi.fn()}
        onSignOut={vi.fn()}
        status="authenticated"
      />,
    );
    expect(screen.getByText('Hesabım')).toBeVisible();
  });
});
