import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { IncidentDiscoverySheet } from '@/components/incident-map/incident-discovery-sheet';
import { IncidentFilters } from '@/components/incident-map/incident-filters';
import { MapControls } from '@/components/incident-map/map-controls';
import { MapHeader } from '@/components/incident-map/map-header';
import { ReportPreviewSheet } from '@/components/incident-map/report-preview-sheet';
import { StatusNotice } from '@/components/incident-map/status-notice';
import type { IncidentType, Report } from '@/types/report';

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

function SearchHarness({ initialExpanded = false }) {
  const [expanded, setExpanded] = useState(initialExpanded);
  return (
    <MapHeader
      demoMode={false}
      expanded={expanded}
      onExpandedChange={setExpanded}
      onSearchChange={vi.fn()}
      onSearchSubmit={vi.fn()}
      searchError={null}
      searching={false}
      searchValue=""
    />
  );
}

function MapControlsHarness() {
  const [mapType, setMapType] = useState<'roadmap' | 'satellite' | 'terrain'>(
    'roadmap',
  );

  return (
    <MapControls
      isLocating={false}
      mapType={mapType}
      onLocate={vi.fn()}
      onMapTypeChange={setMapType}
      onZoomIn={vi.fn()}
      onZoomOut={vi.fn()}
    />
  );
}

function ReportDetailHarness({
  onExpandedChange,
  onFocusReport,
}: {
  onExpandedChange: (expanded: boolean) => void;
  onFocusReport: (report: Report) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  function handleExpandedChange(nextExpanded: boolean) {
    onExpandedChange(nextExpanded);
    setExpanded(nextExpanded);
  }

  return (
    <ReportPreviewSheet
      canDelete={false}
      confirmed={false}
      confirmState="idle"
      expanded={expanded}
      onDelete={vi.fn()}
      onExpandedChange={handleExpandedChange}
      onFocusReport={onFocusReport}
      onReport={vi.fn()}
      onToggleConfirmation={vi.fn()}
      report={report}
    />
  );
}

function IncidentDiscoveryHarness({
  initialExpanded = true,
  onSelectReport,
  onReport,
}: {
  initialExpanded?: boolean;
  onSelectReport: (report: Report) => void;
  onReport: () => void;
}) {
  const [selectedType, setSelectedType] = useState<IncidentType | null>(null);
  const [expanded, setExpanded] = useState(initialExpanded);
  const discoveryReports: Report[] = [
    report,
    {
      ...report,
      id: 'water-low',
      incident_type: 'Water',
      description: 'Eski su arızası',
      confirmation_count: 2,
    },
    {
      ...report,
      id: 'water-high',
      incident_type: 'Water',
      description: 'Çok doğrulanan su arızası',
      confirmation_count: 8,
    },
    {
      ...report,
      id: 'resolved-water',
      incident_type: 'Water',
      description: 'Çözülen su arızası',
      status: 'RESOLVED',
    },
  ];

  return (
    <IncidentDiscoverySheet
      expanded={expanded}
      onBack={() => setSelectedType(null)}
      onExpandedChange={setExpanded}
      onReport={onReport}
      onSelectReport={onSelectReport}
      onSelectType={setSelectedType}
      reports={discoveryReports}
      selectedReportId={null}
      selectedType={selectedType}
    />
  );
}

describe('citizen map chrome', () => {
  it('keeps open incidents compact until the citizen expands them', async () => {
    const user = userEvent.setup();
    render(
      <IncidentDiscoveryHarness
        initialExpanded={false}
        onReport={vi.fn()}
        onSelectReport={vi.fn()}
      />,
    );

    const disclosure = screen.getByRole('button', {
      name: 'Açık bildirimleri göster',
    });
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('3 açık arıza')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Arıza Bildir' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Su, 2 arıza' })).not.toBeInTheDocument();

    await user.click(disclosure);

    expect(
      screen.getByRole('button', { name: 'Açık bildirimleri gizle' }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Su, 2 arıza' })).toBeVisible();
  });

  it('collapses an expanded category without clearing the category selection', async () => {
    const user = userEvent.setup();
    render(
      <IncidentDiscoveryHarness
        onReport={vi.fn()}
        onSelectReport={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Su, 2 arıza' }));
    expect(screen.getByRole('list', { name: 'Su arızaları' })).toBeVisible();

    await user.click(
      screen.getByRole('button', { name: 'Açık bildirimleri gizle' }),
    );
    expect(screen.queryByRole('list', { name: 'Su arızaları' })).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Açık bildirimleri göster' }),
    );
    expect(screen.getByRole('list', { name: 'Su arızaları' })).toBeVisible();
  });

  it('moves from open category counts to confirmation-ranked incidents and back', async () => {
    const onReport = vi.fn();
    const onSelectReport = vi.fn();
    const user = userEvent.setup();
    render(
      <IncidentDiscoveryHarness
        onReport={onReport}
        onSelectReport={onSelectReport}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Su, 2 arıza' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Yol, 1 arıza' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Arıza Bildir' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Su, 2 arıza' }));

    const list = screen.getByRole('list', { name: 'Su arızaları' });
    const rows = within(list).getAllByRole('button');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Çok doğrulanan su arızası'),
      expect.stringContaining('Eski su arızası'),
    ]);
    expect(screen.queryByText('Çözülen su arızası')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arıza Bildir' })).toBeVisible();

    await user.click(rows[0]);
    expect(onSelectReport).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'water-high' }),
    );

    await user.click(screen.getByRole('button', { name: 'Türlere dön' }));
    expect(
      screen.getByRole('button', { name: 'Su, 2 arıza' }),
    ).toBeVisible();
  });

  it('renders the Turkish header and search affordance', () => {
    render(
      <MapHeader
        expanded
        onExpandedChange={vi.fn()}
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

  it('opens and closes the controlled search panel accessibly', async () => {
    const user = userEvent.setup();
    render(<SearchHarness />);
    const trigger = screen.getByRole('button', { name: 'Adres ara' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-controls', 'map-search-panel');

    await user.click(trigger);
    expect(screen.getByPlaceholderText('Adres veya mahalle ara')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Aramayı kapat' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Aramayı kapat' }));
    expect(screen.getByRole('button', { name: 'Adres ara' })).toHaveFocus();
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
        isLocating={false}
        mapType="roadmap"
        onLocate={vi.fn()}
        onMapTypeChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
      />,
    );

    expect(
      screen.getAllByRole('button', { name: 'Konumumu bul' }),
    ).toHaveLength(1);
  });

  it('offers zoom commands and a controlled map type picker', async () => {
    const user = userEvent.setup();
    render(<MapControlsHarness />);

    expect(screen.getByRole('button', { name: 'Yakınlaştır' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Uzaklaştır' })).toBeVisible();

    const layerButton = screen.getByRole('button', {
      name: 'Harita türü: Standart',
    });
    expect(layerButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(layerButton);

    expect(screen.getByRole('button', { name: 'Standart' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Uydu' }));

    expect(
      screen.getByRole('button', { name: 'Harita türü: Uydu' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Standart' })).not.toBeInTheDocument();
  });

  it('keeps the primary report action singular and actionable', async () => {
    const onReport = vi.fn();
    const user = userEvent.setup();
    render(
      <ReportPreviewSheet
        expanded={false}
        onExpandedChange={vi.fn()}
        onFocusReport={vi.fn()}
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

  it('keeps reporting available in a collapsed detail and focuses an expanded report', async () => {
    const onExpandedChange = vi.fn();
    const onFocusReport = vi.fn();
    const user = userEvent.setup();
    render(
      <ReportDetailHarness
        onExpandedChange={onExpandedChange}
        onFocusReport={onFocusReport}
      />,
    );
    expect(screen.getByRole('button', { name: 'Arıza Bildir' })).toBeVisible();
    expect(screen.getByText('Yol')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Arıza detayını aç' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(report.description)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Arıza detayını aç' }));
    expect(onExpandedChange).toHaveBeenNthCalledWith(1, true);
    expect(screen.getByText(report.description)).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Arıza detayını kapat' }),
    ).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Haritada göster' }));
    expect(onFocusReport).toHaveBeenCalledWith(report);

    await user.click(
      screen.getByRole('button', { name: 'Arıza detayını kapat' }),
    );
    expect(onExpandedChange).toHaveBeenNthCalledWith(2, false);
    expect(
      screen.getByRole('button', { name: 'Arıza detayını aç' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(report.description)).not.toBeInTheDocument();
  });

  it('uses status and alert semantics according to urgency', () => {
    const { rerender } = render(
      <StatusNotice
        notice={{ tone: 'success', message: 'Kaydedildi.' }}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Kaydedildi.');

    rerender(
      <StatusNotice
        notice={{ tone: 'error', message: 'Tekrar deneyin.' }}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Tekrar deneyin.');
  });

  it('dismisses the current status notice', async () => {
    const onDismiss = vi.fn();
    const user = userEvent.setup();
    render(
      <StatusNotice
        notice={{ tone: 'success', message: 'Kaydedildi.' }}
        onDismiss={onDismiss}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
