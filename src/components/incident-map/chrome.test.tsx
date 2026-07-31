import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IncidentFilters } from '@/components/incident-map/incident-filters';
import { MapControls } from '@/components/incident-map/map-controls';
import { MapHeader } from '@/components/incident-map/map-header';
import { ReportPreviewSheet } from '@/components/incident-map/report-preview-sheet';
import { StatusNotice } from '@/components/incident-map/status-notice';
import type { Report } from '@/types/report';

const report: Report = {
  id: 'road-1',
  latitude: 36.2,
  longitude: 36.1,
  incident_type: 'Road',
  description: 'Ana caddede derin bir çukur bulunuyor.',
  photo_url: null,
  status: 'OPEN',
  confirmation_count: 4,
  created_at: '2026-07-30T09:00:00.000Z',
  updated_at: '2026-07-30T09:00:00.000Z',
  device_id: 'demo',
};

describe('citizen map chrome', () => {
  it('renders the Turkish header and search affordance', () => {
    render(
      <MapHeader
        searchValue=""
        searching={false}
        searchError={null}
        onSearchChange={vi.fn()}
        onSearchSubmit={vi.fn()}
        demoMode
      />,
    );

    expect(screen.getByText('HatayArıza')).toBeVisible();
    expect(
      screen.getByText('Kent sorunlarını birlikte görünür kılalım'),
    ).toBeVisible();
    expect(
      screen.getByPlaceholderText('Adres veya mahalle ara'),
    ).toBeVisible();
  });

  it('uses pressable Turkish category filters', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<IncidentFilters value="All" onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Tümü' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Yol' }));
    expect(onChange).toHaveBeenCalledWith('Road');
  });

  it('exposes one clear geolocation control', () => {
    render(
      <MapControls
        onLocate={vi.fn()}
        isLocating={false}
      />,
    );

    expect(
      screen.getAllByRole('button', { name: 'Konumumu bul' }),
    ).toHaveLength(1);
  });

  it('keeps the primary report action singular and actionable', async () => {
    const onReport = vi.fn();
    const user = userEvent.setup();
    render(
      <ReportPreviewSheet
        report={report}
        onReport={onReport}
        onToggleConfirmation={vi.fn()}
        onDelete={vi.fn()}
        confirmState="idle"
        confirmed={false}
        canDelete={false}
      />,
    );

    const action = screen.getByRole('button', { name: 'Arıza Bildir' });
    expect(action).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Arıza Bildir' })).toHaveLength(
      1,
    );
    await user.click(action);
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it('uses status and alert semantics according to urgency', () => {
    const { rerender } = render(
      <StatusNotice notice={{ tone: 'success', message: 'Kaydedildi.' }} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Kaydedildi.');

    rerender(
      <StatusNotice notice={{ tone: 'error', message: 'Tekrar deneyin.' }} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Tekrar deneyin.');
  });
});
