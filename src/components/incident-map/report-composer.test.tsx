import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReportComposer } from '@/components/incident-map/report-composer';

describe('report composer', () => {
  it('renders an accessible civic issue dialog', () => {
    render(
      <ReportComposer
        error={null}
        location={{ lng: 36.2, lat: 36.2 }}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        open
        submitting={false}
      />,
    );

    expect(
      screen.getByRole('dialog', { name: 'Arıza detayları' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Arıza türü')).toBeVisible();
    expect(screen.getByLabelText('Açıklama')).toBeVisible();
    expect(
      screen.getByLabelText('Fotoğraf ekle (isteğe bağlı)'),
    ).toBeVisible();
  });

  it('links empty-description feedback to the field', async () => {
    const user = userEvent.setup();
    render(
      <ReportComposer
        error={null}
        location={{ lng: 36.2, lat: 36.2 }}
        onOpenChange={vi.fn()}
        onSubmit={vi.fn()}
        open
        submitting={false}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    const field = screen.getByLabelText('Açıklama');
    const feedback = screen.getByText('Sorunu kısaca açıklayın.');
    expect(feedback).toBeVisible();
    expect(field).toHaveAttribute('aria-describedby', feedback.id);
  });

  it('rejects descriptions shorter than the database minimum', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <ReportComposer
        error={null}
        location={{ lng: 36.2, lat: 36.2 }}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
        open
        submitting={false}
      />,
    );

    await user.type(screen.getByLabelText('Açıklama'), 'Su yok');
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    const field = screen.getByLabelText('Açıklama');
    const feedback = screen.getByText('Açıklama en az 10 karakter olmalıdır.');
    expect(feedback).toBeVisible();
    expect(field).toHaveAttribute('aria-describedby', feedback.id);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the selected type and keeps values when submission fails', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('network'));
    const user = userEvent.setup();
    render(
      <ReportComposer
        error="Bildirim gönderilemedi. Lütfen tekrar deneyin."
        location={{ lng: 36.2, lat: 36.2 }}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
        open
        submitting={false}
      />,
    );

    await user.selectOptions(screen.getByLabelText('Arıza türü'), 'Road');
    await user.type(
      screen.getByLabelText('Açıklama'),
      'Ana caddede derin bir çukur var.',
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        incidentType: 'Road',
        description: 'Ana caddede derin bir çukur var.',
        photoFile: null,
      }),
    );
    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Ana caddede derin bir çukur var.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Bildirim gönderilemedi. Lütfen tekrar deneyin.',
    );
  });

  it('restores a newer saved draft exactly once without restoring a photo', async () => {
    const user = userEvent.setup();
    const props = {
      error: null,
      location: { lng: 36.2, lat: 36.2 },
      onOpenChange: vi.fn(),
      onSubmit: vi.fn(),
      open: true,
      submitting: false,
    };
    const { rerender } = render(
      <ReportComposer
        {...props}
        restoredDraft={{
          incidentType: 'Road',
          description: 'Kaydedilmiş yol arızası',
          location: props.location,
          hadPhoto: true,
          createdAt: 100,
        }}
      />,
    );

    expect(screen.getByLabelText('Arıza türü')).toHaveValue('Road');
    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Kaydedilmiş yol arızası',
    );
    expect(screen.getByText('Fotoğraf seçin veya çekin')).toBeVisible();

    await user.clear(screen.getByLabelText('Açıklama'));
    await user.type(screen.getByLabelText('Açıklama'), 'Kullanıcının yeni metni');
    rerender(
      <ReportComposer
        {...props}
        restoredDraft={{
          incidentType: 'Road',
          description: 'Kaydedilmiş yol arızası',
          location: props.location,
          hadPhoto: true,
          createdAt: 100,
        }}
      />,
    );

    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Kullanıcının yeni metni',
    );
  });
});
