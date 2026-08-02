import { act, render, screen, waitFor } from '@testing-library/react';
import { forwardRef, useImperativeHandle } from 'react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentMap } from '@/components/incident-map';
import type { AuthContextValue } from '@/components/auth/auth-provider';
import type { Report } from '@/types/report';

const mocks = vi.hoisted(() => ({
  fetchReports: vi.fn(),
  fetchMyReportState: vi.fn(),
  createReport: vi.fn(),
  confirmReport: vi.fn(),
  unconfirmReport: vi.fn(),
  deleteReport: vi.fn(),
  removeReportPhoto: vi.fn(),
  uploadReportPhoto: vi.fn(),
  useAuth: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  consumePendingIntent: vi.fn(),
  clearAuthReturnError: vi.fn(),
  flyTo: vi.fn(),
  setMapType: vi.fn(),
  searchPlaces: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
}));

vi.mock('@/lib/reports', () => ({
  fetchReports: mocks.fetchReports,
  fetchMyReportState: mocks.fetchMyReportState,
  createReport: mocks.createReport,
  confirmReport: mocks.confirmReport,
  unconfirmReport: mocks.unconfirmReport,
  deleteReport: mocks.deleteReport,
  ReportActionError: class ReportActionError extends Error {
    constructor(
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: mocks.useAuth,
}));

vi.mock('@/lib/storage', () => ({
  removeReportPhoto: mocks.removeReportPhoto,
  uploadReportPhoto: mocks.uploadReportPhoto,
}));

vi.mock('@/components/incident-map/map-canvas', () => ({
  MapCanvas: forwardRef(function MockMapCanvas(
    {
      confirmState,
      confirmedReportIds,
      onDeleteReport,
      onLocationSelect,
      onReportSelect,
      onToggleConfirmation,
      ownedReportIds,
      selectedReportId,
    }: {
      confirmState: 'idle' | 'loading' | 'success' | 'error';
      confirmedReportIds: string[];
      onDeleteReport: (id: string) => void;
      onLocationSelect: (point: { lng: number; lat: number }) => void;
      onReportSelect: (id: string | null) => void;
      onToggleConfirmation: (id: string) => void;
      ownedReportIds: string[];
      selectedReportId: string | null;
    },
    ref,
  ) {
    useImperativeHandle(ref, () => ({
      flyTo: mocks.flyTo,
      setMapType: mocks.setMapType,
      searchPlaces: mocks.searchPlaces,
      zoomIn: mocks.zoomIn,
      zoomOut: mocks.zoomOut,
    }));
    return (
      <div aria-label="Test haritası">
        <span aria-label="Test doğrulama durumu">{confirmState}</span>
        <button
          onClick={() => onLocationSelect({ lng: 36.2, lat: 36.2 })}
          type="button"
        >
          Haritada konum seç
        </button>
        <button onClick={() => onReportSelect('demo-road-1')} type="button">
          Yol arızasını seç
        </button>
        <button onClick={() => onReportSelect('water-other')} type="button">
          Diğer arızayı seç
        </button>
        {selectedReportId ? (
          <section aria-label="Test arıza popup">
            <span>{selectedReportId}</span>
            <button
              disabled={confirmState === 'loading'}
              onClick={() => onToggleConfirmation(selectedReportId)}
              type="button"
            >
              {confirmedReportIds.includes(selectedReportId)
                ? 'Doğrulamayı geri al'
                : 'Bu arıza devam ediyor'}
            </button>
            {ownedReportIds.includes(selectedReportId) ? (
              <button
                aria-label="Kaydı sil"
                onClick={() => onDeleteReport(selectedReportId)}
                type="button"
              >
                Kaydı sil
              </button>
            ) : null}
          </section>
        ) : null}
      </div>
    );
  }),
}));

const seedReport: Report = {
  id: 'demo-road-1',
  latitude: 36.2,
  longitude: 36.2,
  incident_type: 'Road',
  description: 'Ana caddede derin bir çukur bulunuyor.',
  photo_url: null,
  status: 'OPEN',
  confirmation_count: 2,
  created_at: '2026-07-30T09:00:00.000Z',
  updated_at: '2026-07-30T09:00:00.000Z',
  device_id: 'demo',
};

const otherReport: Report = {
  ...seedReport,
  id: 'water-other',
  incident_type: 'Water',
  description: 'İkinci rapordaki su arızası.',
  latitude: 36.21,
  longitude: 36.19,
};

function authValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return { ...baseAuthValue(), ...overrides };
}

function baseAuthValue(): AuthContextValue {
  return {
    status: 'authenticated' as const,
    user: { id: 'account-1', email: 'citizen@example.com' },
    authReturnFailed: false,
    signIn: mocks.signIn,
    signOut: mocks.signOut,
    consumePendingIntent: mocks.consumePendingIntent,
    clearAuthReturnError: mocks.clearAuthReturnError,
  };
}

function setDesktopViewport(matches: boolean) {
  const changeListeners = new Set<(event: MediaQueryListEvent) => void>();
  const mediaQueryList = {
    matches,
    media: '(min-width: 768px)',
    onchange: null,
    addEventListener: vi.fn(
      (type: string, listener: (event: MediaQueryListEvent) => void) => {
        if (type === 'change') changeListeners.add(listener);
      },
    ),
    removeEventListener: vi.fn(
      (type: string, listener: (event: MediaQueryListEvent) => void) => {
        if (type === 'change') changeListeners.delete(listener);
      },
    ),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn((event: MediaQueryListEvent) => {
      changeListeners.forEach((listener) => listener(event));
      return true;
    }),
  };

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue(mediaQueryList),
  });

  return {
    setMatches(nextMatches: boolean) {
      mediaQueryList.matches = nextMatches;
      mediaQueryList.dispatchEvent({
        matches: nextMatches,
        media: mediaQueryList.media,
      } as MediaQueryListEvent);
    },
  };
}

async function openSelectedReport(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Yol arızasını seç' }));
  await screen.findByRole('region', { name: 'Test arıza popup' });
}

describe('IncidentMap citizen reporting flow', () => {
  beforeEach(() => {
    setDesktopViewport(true);
    localStorage.clear();
    sessionStorage.clear();
    mocks.fetchReports.mockReset().mockResolvedValue([seedReport]);
    mocks.createReport.mockReset();
    mocks.confirmReport.mockReset();
    mocks.unconfirmReport.mockReset();
    mocks.deleteReport.mockReset();
    mocks.fetchMyReportState.mockReset().mockResolvedValue({
      confirmedReportIds: [],
      ownedReportIds: [],
    });
    mocks.signIn.mockReset().mockResolvedValue(undefined);
    mocks.signOut.mockReset().mockResolvedValue(undefined);
    mocks.consumePendingIntent.mockReset().mockReturnValue(null);
    mocks.clearAuthReturnError.mockReset();
    mocks.useAuth.mockReset().mockImplementation(() => authValue());
    mocks.uploadReportPhoto.mockReset();
    mocks.removeReportPhoto.mockReset().mockResolvedValue(undefined);
    mocks.flyTo.mockReset();
    mocks.setMapType.mockReset();
    mocks.searchPlaces.mockReset().mockResolvedValue([]);
    mocks.zoomIn.mockReset();
    mocks.zoomOut.mockReset();
  });

  it('filters by category, ranks incidents, then focuses and selects a list report', async () => {
    const waterLow: Report = {
      ...seedReport,
      id: 'water-low',
      incident_type: 'Water',
      description: 'Az doğrulanan su arızası',
      confirmation_count: 2,
    };
    const waterHigh: Report = {
      ...waterLow,
      id: 'water-high',
      latitude: 36.21,
      longitude: 36.18,
      description: 'Çok doğrulanan su arızası',
      confirmation_count: 9,
    };
    mocks.fetchReports.mockResolvedValue([waterLow, seedReport, waterHigh]);
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(
      await screen.findByRole('button', { name: 'Açık bildirimleri göster' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Su, 2 arıza' }),
    );
    const rows = screen.getAllByRole('button', { name: /su arızası, \d+ doğrulama/i });
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Çok doğrulanan su arızası'),
      expect.stringContaining('Az doğrulanan su arızası'),
    ]);

    await user.click(rows[0]);

    expect(mocks.flyTo).toHaveBeenCalledWith(
      { lng: 36.18, lat: 36.21 },
      16,
    );
    expect(screen.getByRole('region', { name: 'Test arıza popup' })).toHaveTextContent(
      'water-high',
    );
    expect(rows[0]).toHaveAttribute('aria-pressed', 'true');
  });

  it('routes camera and map type controls to the map canvas', async () => {
    const user = userEvent.setup();
    render(<IncidentMap />);
    await screen.findByRole('button', { name: 'Açık bildirimleri göster' });

    await user.click(screen.getByRole('button', { name: 'Yakınlaştır' }));
    await user.click(screen.getByRole('button', { name: 'Uzaklaştır' }));
    await user.click(
      screen.getByRole('button', { name: 'Harita türü: Standart' }),
    );
    await user.click(screen.getByRole('button', { name: 'Uydu' }));

    expect(mocks.zoomIn).toHaveBeenCalledOnce();
    expect(mocks.zoomOut).toHaveBeenCalledOnce();
    expect(mocks.setMapType).toHaveBeenCalledWith('satellite');
    expect(
      screen.getByRole('button', { name: 'Harita türü: Uydu' }),
    ).toBeVisible();
  });

  it('keeps account actions independent from the map search surface', async () => {
    render(<IncidentMap />);

    const searchRegion = await screen.findByRole('region', {
      name: 'Harita araması',
    });
    const accountRegion = screen.getByRole('region', {
      name: 'Hesap işlemleri',
    });

    expect(searchRegion).toContainElement(screen.getByText('HatayArıza'));
    expect(accountRegion).toContainElement(
      screen.getByRole('button', { name: 'Çıkış yap' }),
    );
    expect(searchRegion).not.toContainElement(accountRegion);
    expect(accountRegion).not.toContainElement(searchRegion);
  });

  it('starts a two-stage report and announces successful submission', async () => {
    const created: Report = {
      ...seedReport,
      id: 'created-road',
      description: 'Köprü girişinde derin bir çukur var.',
      confirmation_count: 0,
    };
    mocks.createReport.mockResolvedValue(created);
    const user = userEvent.setup();
    render(<IncidentMap />);

    expect(await screen.findByText('HatayArıza')).toBeVisible();
    expect(
      screen.getAllByRole('button', { name: 'Arıza Bildir' }),
    ).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
    expect(
      screen.getByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    expect(
      screen.getByRole('dialog', { name: 'Arıza detayları' }),
    ).toBeVisible();

    await user.type(
      screen.getByLabelText('Açıklama'),
      'Köprü girişinde derin bir çukur var.',
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Arıza detayları' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Bildiriminiz alındı.',
    );
  });

  it('keeps form values and surfaces a failed submission', async () => {
    mocks.createReport.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    render(<IncidentMap />);

    await screen.findByText('HatayArıza');
    await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    await user.type(
      screen.getByLabelText('Açıklama'),
      'Mahalle girişinde su borusu patladı.',
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bildirim gönderilemedi. Lütfen tekrar deneyin.',
    );
    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Mahalle girişinde su borusu patladı.',
    );
  });

  it('maps duplicate confirmations to clear Turkish feedback', async () => {
    mocks.confirmReport.mockRejectedValue(
      Object.assign(new Error('duplicate'), { code: 'ALREADY_CONFIRMED' }),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);

    await openSelectedReport(user);
    await user.click(
      screen.getByRole('button', { name: 'Bu arıza devam ediyor' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bu bildirimi daha önce doğruladınız.',
    );
  });

  it('requests geolocation only after the citizen asks for it', async () => {
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    const user = userEvent.setup();
    render(<IncidentMap />);

    await screen.findByText('HatayArıza');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Konumumu bul' }));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('centers the map after successful geolocation', async () => {
    let succeed: PositionCallback | undefined;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success: PositionCallback) => {
          succeed = success;
        }),
      },
    });
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Konumumu bul' }));
    act(() => {
      succeed?.({
        coords: { latitude: 36.2027, longitude: 36.16 },
      } as GeolocationPosition);
    });

    expect(mocks.flyTo).toHaveBeenCalledWith(
      { lat: 36.2027, lng: 36.16 },
      15,
    );
    expect(screen.queryByText('Konumunuz bulunuyor…')).not.toBeInTheDocument();
  });

  it.each([
    [1, 'Konum izni kapalı. Tarayıcı veya site ayarlarından konum erişimini açıp tekrar deneyin.'],
    [2, 'Konumunuz belirlenemedi. GPS veya ağ bağlantınızı kontrol edip tekrar deneyin.'],
    [3, 'Konum alınırken zaman aşımı oluştu. Lütfen tekrar deneyin.'],
    [99, 'Konumunuz alınamadı. Lütfen tekrar deneyin.'],
  ] as const)('explains geolocation failure code %s', async (code, message) => {
    let fail: PositionErrorCallback | undefined;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn(
          (_success: PositionCallback, failure?: PositionErrorCallback | null) => {
            fail = failure ?? undefined;
          },
        ),
      },
    });
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Konumumu bul' }));
    act(() => fail?.({ code } as GeolocationPositionError));

    expect(await screen.findByRole('status')).toHaveTextContent(message);
    expect(mocks.flyTo).not.toHaveBeenCalled();
  });

  it('shows Google address results and focuses the selected place', async () => {
    mocks.searchPlaces.mockResolvedValue([
      {
        placeName: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
        point: { lng: 36.1458, lat: 36.1302 },
      },
    ]);
    const user = userEvent.setup();
    render(<IncidentMap />);
    await screen.findByText('HatayArıza');

    await user.type(
      screen.getByPlaceholderText('Adres veya mahalle ara'),
      'Harbiye',
    );
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    await user.click(
      await screen.findByRole('button', {
        name: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
      }),
    );

    expect(screen.getByPlaceholderText('Adres veya mahalle ara')).toHaveValue(
      'Harbiye Mahallesi, Defne/Hatay, Türkiye',
    );
    expect(
      screen.getByPlaceholderText('Adres veya mahalle ara'),
    ).toBeVisible();
    expect(mocks.flyTo).toHaveBeenCalledWith(
      { lng: 36.1458, lat: 36.1302 },
      15,
    );
  });

  it('uses mobile panel defaults and collapses search after choosing a result', async () => {
    setDesktopViewport(false);
    mocks.searchPlaces.mockResolvedValue([
      {
        placeName: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
        point: { lng: 36.1458, lat: 36.1302 },
      },
    ]);
    const user = userEvent.setup();
    render(<IncidentMap />);

    expect(
      await screen.findByRole('button', { name: 'Adres ara' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.getByRole('button', { name: 'Açık bildirimleri göster' }),
    ).toBeVisible();
    expect(screen.getByText('1 açık arıza')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Adres ara' }));
    await user.type(
      screen.getByPlaceholderText('Adres veya mahalle ara'),
      'Harbiye',
    );
    await user.click(screen.getByRole('button', { name: 'Ara' }));
    await user.click(
      await screen.findByRole('button', {
        name: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
      }),
    );
    expect(screen.getByRole('button', { name: 'Adres ara' })).toBeVisible();
  });

  it('keeps mobile search and incident discovery from expanding together', async () => {
    setDesktopViewport(false);
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(
      await screen.findByRole('button', { name: 'Açık bildirimleri göster' }),
    );
    expect(screen.getByRole('button', { name: 'Yol, 1 arıza' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Adres ara' }));
    expect(screen.getByPlaceholderText('Adres veya mahalle ara')).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Açık bildirimleri göster' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Yol, 1 arıza' }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Açık bildirimleri göster' }),
    );
    expect(screen.getByRole('button', { name: 'Adres ara' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Yol, 1 arıza' })).toBeVisible();
  });

  it('preserves a deliberate search choice across viewport changes', async () => {
    const viewport = setDesktopViewport(true);
    const user = userEvent.setup();
    render(<IncidentMap />);
    await screen.findByText('HatayArıza');

    await user.click(screen.getByRole('button', { name: 'Aramayı kapat' }));
    expect(screen.getByRole('button', { name: 'Adres ara' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Adres ara' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    act(() => viewport.setMatches(false));
    expect(screen.getByRole('button', { name: 'Adres ara' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Adres ara' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    act(() => viewport.setMatches(true));
    expect(screen.getByRole('button', { name: 'Adres ara' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Adres ara' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('opens and focuses the selected marker report', async () => {
    const user = userEvent.setup();
    render(<IncidentMap />);
    await screen.findByRole('button', { name: 'Açık bildirimleri göster' });

    await user.click(
      screen.getByRole('button', { name: 'Yol arızasını seç' }),
    );
    expect(screen.getByRole('region', { name: 'Test arıza popup' })).toHaveTextContent(
      seedReport.id,
    );
    expect(mocks.flyTo).toHaveBeenCalledWith({ lng: 36.2, lat: 36.2 }, 15);
  });

  it('shows Turkish feedback instead of focusing invalid report coordinates', async () => {
    mocks.fetchReports.mockResolvedValue([
      { ...seedReport, longitude: Number.NaN },
    ]);
    const user = userEvent.setup();
    render(<IncidentMap />);
    await screen.findByRole('button', { name: 'Açık bildirimleri göster' });

    await user.click(
      screen.getByRole('button', { name: 'Yol arızasını seç' }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Arızanın harita konumu geçersiz.',
    );
    expect(mocks.flyTo).not.toHaveBeenCalled();
  });

  it('dismisses only the current notice and allows a later notice', async () => {
    const user = userEvent.setup();
    render(<IncidentMap />);
    await screen.findByText('HatayArıza');

    await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Haritada arızanın olduğu noktaya dokunun.',
    );
    await user.click(
      screen.getByRole('button', { name: 'Bildirimi kapat' }),
    );
    expect(
      screen.queryByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Haritada arızanın olduğu noktaya dokunun.',
    );
  });

  it('lets a citizen undo a successful confirmation', async () => {
    mocks.confirmReport.mockResolvedValue({
      ...seedReport,
      confirmation_count: 3,
    });
    mocks.unconfirmReport.mockResolvedValue(seedReport);
    const user = userEvent.setup();
    render(<IncidentMap />);

    await openSelectedReport(user);
    await user.click(
      screen.getByRole('button', { name: 'Bu arıza devam ediyor' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Doğrulamayı geri al' }),
    );

    expect(mocks.unconfirmReport).toHaveBeenCalledWith(seedReport.id);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Doğrulama geri alındı.',
    );
  });

  it('lets a citizen delete a report created by the account', async () => {
    const created: Report = {
      ...seedReport,
      id: 'created-owned',
      description: 'Köprü girişinde yeni bir yol çukuru var.',
      confirmation_count: 0,
    };
    mocks.createReport.mockResolvedValue(created);
    mocks.deleteReport.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<IncidentMap />);

    await screen.findByText('HatayArıza');
    await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    await user.type(
      screen.getByLabelText('Açıklama'),
      created.description,
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));
    expect(
      await screen.findByRole('region', { name: 'Test arıza popup' }),
    ).toHaveTextContent(created.id);

    await user.click(screen.getByRole('button', { name: 'Kaydı sil' }));
    expect(
      screen.getByRole('dialog', { name: 'Bildirimi sil' }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Evet, kaydı sil' }));

    expect(mocks.deleteReport).toHaveBeenCalledWith(created.id);
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Bildiriminiz silindi.',
    );
    await user.click(
      screen.getByRole('button', { name: 'Açık bildirimleri göster' }),
    );
    expect(screen.getByRole('list', { name: 'Yol arızaları' })).toBeVisible();
    expect(
      screen.queryByRole('region', { name: 'Test arıza popup' }),
    ).not.toBeInTheDocument();
  });

  it('associates the reserved photo path and cleans it up when report creation fails', async () => {
    const reservedPhoto = {
      path: 'report-12345678-1234-4234-8234-123456789abc.jpg',
    };
    mocks.uploadReportPhoto.mockResolvedValue(reservedPhoto);
    mocks.createReport.mockRejectedValue(new Error('report insert failed'));
    const user = userEvent.setup();
    render(<IncidentMap />);

    await screen.findByText('HatayArıza');
    await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    await user.type(
      screen.getByLabelText('Açıklama'),
      'Fotoğraflı arıza oluşturulamadı.',
    );
    await user.upload(
      screen.getByLabelText('Fotoğraf ekle (isteğe bağlı)'),
      new File(['photo'], 'road.jpg', { type: 'image/jpeg' }),
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    expect(mocks.createReport).toHaveBeenCalledWith(
      expect.objectContaining({ photo_path: reservedPhoto.path }),
    );
    expect(mocks.createReport.mock.calls[0]?.[0]).not.toHaveProperty('photo_url');
    expect(mocks.removeReportPhoto).toHaveBeenCalledWith(reservedPhoto.path);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bildirim gönderilemedi. Lütfen tekrar deneyin.',
    );
  });

  it('gates an anonymous report and preserves the Google report intent', async () => {
    mocks.useAuth.mockImplementation(() =>
      authValue({ status: 'anonymous', user: null }),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));

    expect(screen.getByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
    expect(
      screen.queryByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));
    expect(mocks.signIn).toHaveBeenCalledWith('google', {
      kind: 'report',
      createdAt: expect.any(Number),
    });
  });

  it('uses a non-action intent for the account sign-in control and does not start a report after login', async () => {
    let currentAuth = authValue({ status: 'anonymous', user: null });
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Giriş yap' }));
    await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));

    expect(mocks.signIn).toHaveBeenCalledWith('google', {
      kind: 'account',
      createdAt: expect.any(Number),
    });

    currentAuth = authValue();
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalled());

    expect(
      screen.queryByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'Arıza detayları' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Bu arıza artık kullanılamıyor.')).not.toBeInTheDocument();
  });

  it('gates an anonymous confirmation and preserves the Google target', async () => {
    mocks.useAuth.mockImplementation(() =>
      authValue({ status: 'anonymous', user: null }),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);

    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));

    expect(mocks.signIn).toHaveBeenCalledWith('google', {
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: expect.any(Number),
    });
    expect(mocks.confirmReport).not.toHaveBeenCalled();
  });

  it('keeps an unavailable authentication action inside the sheet without calling OAuth', async () => {
    mocks.useAuth.mockImplementation(() =>
      authValue({ status: 'unavailable', user: null }),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Giriş hizmeti şu anda kullanılamıyor.',
    );
    await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it('resumes an in-memory report intent when a loading session becomes authenticated', async () => {
    let currentAuth = authValue({ status: 'loading', user: null });
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    expect(screen.getByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
    currentAuth = authValue();
    view.rerender(<IncidentMap />);

    expect(
      await screen.findByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).toBeVisible();
    expect(screen.queryByRole('dialog', { name: 'Giriş yap' })).not.toBeInTheDocument();
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it('keeps a loading intent safe when authentication becomes unavailable', async () => {
    let currentAuth = authValue({ status: 'loading', user: null });
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    currentAuth = authValue({ status: 'unavailable', user: null });
    view.rerender(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Giriş hizmeti şu anda kullanılamıyor.',
    );
    expect(mocks.signIn).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).not.toBeInTheDocument();
  });

  it('does not resume an in-memory intent canceled by closing the auth sheet', async () => {
    let currentAuth = authValue({ status: 'anonymous', user: null });
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Kapat' }));
    currentAuth = authValue();
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      screen.queryByText('Haritada arızanın olduğu noktaya dokunun.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Arıza detayları' })).not.toBeInTheDocument();
  });

  it('resumes a pending confirmation once and focuses its popup', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    mocks.confirmReport.mockResolvedValue({
      ...seedReport,
      confirmation_count: 3,
    });
    render(<IncidentMap />);

    await waitFor(() => expect(mocks.confirmReport).toHaveBeenCalledTimes(1));
    expect(mocks.confirmReport).toHaveBeenCalledWith(seedReport.id);
    expect(screen.getByRole('region', { name: 'Test arıza popup' })).toHaveTextContent(
      seedReport.id,
    );
    expect(mocks.flyTo).toHaveBeenCalledWith({ lng: 36.2, lat: 36.2 }, 16);
    expect(mocks.unconfirmReport).not.toHaveBeenCalled();
  });

  it('does not invert an already-confirmed resumed intent', async () => {
    mocks.fetchMyReportState.mockResolvedValue({
      confirmedReportIds: [seedReport.id],
      ownedReportIds: [],
    });
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    render(<IncidentMap />);

    await waitFor(() => expect(mocks.consumePendingIntent).toHaveBeenCalledTimes(1));
    expect(mocks.confirmReport).not.toHaveBeenCalled();
    expect(mocks.unconfirmReport).not.toHaveBeenCalled();
  });

  it('drops a resumed confirmation when the report is no longer available', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: 'removed-report',
      createdAt: Date.now(),
    });
    render(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bu arıza artık kullanılamıyor.',
    );
    expect(mocks.confirmReport).not.toHaveBeenCalled();
    expect(mocks.unconfirmReport).not.toHaveBeenCalled();
  });

  it('reconciles an already-confirmed resume with the account relationship UI', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    mocks.confirmReport.mockRejectedValue(
      Object.assign(new Error('duplicate'), { code: 'ALREADY_CONFIRMED' }),
    );
    render(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bu bildirimi daha önce doğruladınız.',
    );
    expect(screen.getByRole('button', { name: 'Doğrulamayı geri al' })).toBeVisible();
  });

  it('maps a resumed daily confirmation limit to the existing Turkish notice', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    mocks.confirmReport.mockRejectedValue(
      Object.assign(new Error('limit'), { code: 'DAILY_LIMIT' }),
    );
    render(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bugünkü doğrulama sınırına ulaştınız.',
    );
  });

  it('reopens authentication when a resumed confirmation session expired', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    mocks.confirmReport.mockRejectedValue(
      Object.assign(new Error('expired'), { code: 'AUTH_REQUIRED' }),
    );
    render(<IncidentMap />);

    expect(await screen.findByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
    expect(screen.getByText('Doğrulamak için yeniden giriş yapmalısınız.')).toBeInTheDocument();
  });

  it('maps a missing report returned by resumed confirmation', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    mocks.confirmReport.mockRejectedValue(
      Object.assign(new Error('removed'), { code: 'NOT_FOUND' }),
    );
    render(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bu arıza artık kullanılamıyor.',
    );
  });

  it('waits for the new account relationship state before resuming', async () => {
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const view = render(<IncidentMap />);
    await waitFor(() => expect(mocks.consumePendingIntent).toHaveBeenCalledTimes(1));

    let resolveRelationship!: (value: {
      confirmedReportIds: string[];
      ownedReportIds: string[];
    }) => void;
    mocks.fetchMyReportState.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRelationship = resolve;
        }),
    );
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);

    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(2));
    expect(mocks.consumePendingIntent).toHaveBeenCalledTimes(1);

    resolveRelationship({
      confirmedReportIds: [seedReport.id],
      ownedReportIds: [],
    });
    await waitFor(() => expect(mocks.consumePendingIntent).toHaveBeenCalledTimes(2));
    expect(mocks.confirmReport).not.toHaveBeenCalled();
  });

  it('does not expose or act on account A relationships while account B loads', async () => {
    mocks.fetchMyReportState.mockResolvedValueOnce({
      confirmedReportIds: [seedReport.id],
      ownedReportIds: [seedReport.id],
    });
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await openSelectedReport(user);
    expect(await screen.findByRole('button', { name: 'Kaydı sil' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Doğrulamayı geri al' })).toBeVisible();

    mocks.fetchMyReportState.mockImplementationOnce(
      () => new Promise(() => undefined),
    );
    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);

    expect(screen.queryByRole('button', { name: 'Kaydı sil' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bu arıza devam ediyor' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    expect(mocks.confirmReport).not.toHaveBeenCalled();
    expect(mocks.unconfirmReport).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Hesap bilgileri yükleniyor. Lütfen bekleyin.',
    );
  });

  it('closes account A deletion confirmation when account B takes over', async () => {
    mocks.fetchMyReportState.mockResolvedValueOnce({
      confirmedReportIds: [],
      ownedReportIds: [seedReport.id],
    });
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(await screen.findByRole('button', { name: 'Kaydı sil' }));
    expect(screen.getByRole('dialog', { name: 'Bildirimi sil' })).toBeVisible();

    mocks.fetchMyReportState.mockImplementationOnce(
      () => new Promise(() => undefined),
    );
    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);

    expect(screen.queryByRole('dialog', { name: 'Bildirimi sil' })).not.toBeInTheDocument();
    expect(mocks.deleteReport).not.toHaveBeenCalled();
  });

  it('does not apply account A confirm completion to account B relationships', async () => {
    mocks.fetchMyReportState
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] })
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] });
    let resolveConfirm!: (report: Report) => void;
    mocks.confirmReport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveConfirm = resolve;
        }),
    );
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));

    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(2));
    await act(async () => {
      resolveConfirm({ ...seedReport, confirmation_count: 3 });
    });

    expect(screen.getByRole('button', { name: 'Bu arıza devam ediyor' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Doğrulamayı geri al' })).not.toBeInTheDocument();
  });

  it('does not apply account A unconfirm completion to account B relationships', async () => {
    mocks.fetchMyReportState
      .mockResolvedValueOnce({
        confirmedReportIds: [seedReport.id],
        ownedReportIds: [],
      })
      .mockResolvedValueOnce({
        confirmedReportIds: [seedReport.id],
        ownedReportIds: [],
      });
    let resolveUnconfirm!: (report: Report) => void;
    mocks.unconfirmReport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUnconfirm = resolve;
        }),
    );
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(await screen.findByRole('button', { name: 'Doğrulamayı geri al' }));

    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);
    await screen.findByRole('button', { name: 'Doğrulamayı geri al' });
    await act(async () => {
      resolveUnconfirm(seedReport);
    });

    expect(screen.getByRole('button', { name: 'Doğrulamayı geri al' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Bu arıza devam ediyor' })).not.toBeInTheDocument();
  });

  it('does not apply account A resumed confirm success to account B relationships', async () => {
    mocks.fetchMyReportState
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] })
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] });
    mocks.consumePendingIntent
      .mockReturnValueOnce({
        kind: 'confirm',
        reportId: seedReport.id,
        createdAt: Date.now(),
      })
      .mockReturnValue(null);
    let resolveConfirm!: (report: Report) => void;
    mocks.confirmReport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveConfirm = resolve;
        }),
    );
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const view = render(<IncidentMap />);
    await waitFor(() => expect(mocks.confirmReport).toHaveBeenCalledTimes(1));

    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(2));
    await act(async () => {
      resolveConfirm({ ...seedReport, confirmation_count: 3 });
    });

    expect(screen.getByRole('button', { name: 'Bu arıza devam ediyor' })).toBeVisible();
  });

  it('does not reconcile account A resumed duplicate into account B relationships', async () => {
    mocks.fetchMyReportState
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] })
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] });
    mocks.consumePendingIntent
      .mockReturnValueOnce({
        kind: 'confirm',
        reportId: seedReport.id,
        createdAt: Date.now(),
      })
      .mockReturnValue(null);
    let rejectConfirm!: (error: Error) => void;
    mocks.confirmReport.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectConfirm = reject;
        }),
    );
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const view = render(<IncidentMap />);
    await waitFor(() => expect(mocks.confirmReport).toHaveBeenCalledTimes(1));

    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(2));
    await act(async () => {
      rejectConfirm(
        Object.assign(new Error('duplicate'), { code: 'ALREADY_CONFIRMED' }),
      );
    });

    expect(screen.getByRole('button', { name: 'Bu arıza devam ediyor' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Doğrulamayı geri al' })).not.toBeInTheDocument();
  });

  it('does not write confirmation before the current relationship state loads', async () => {
    mocks.fetchMyReportState.mockImplementationOnce(
      () => new Promise(() => undefined),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);

    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));

    expect(mocks.confirmReport).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('idle');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Hesap bilgileri yükleniyor. Lütfen bekleyin.',
    );
  });

  it('clears account A loading confirmation immediately after switching to B', async () => {
    mocks.fetchMyReportState.mockResolvedValueOnce({
      confirmedReportIds: [],
      ownedReportIds: [],
    });
    mocks.confirmReport.mockImplementationOnce(() => new Promise(() => undefined));
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');

    mocks.fetchMyReportState.mockImplementationOnce(
      () => new Promise(() => undefined),
    );
    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);

    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('idle');
  });

  it('does not let stale resumed A completion clear newer B loading state', async () => {
    mocks.fetchMyReportState
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] })
      .mockResolvedValueOnce({ confirmedReportIds: [], ownedReportIds: [] });
    mocks.consumePendingIntent
      .mockReturnValueOnce({
        kind: 'confirm',
        reportId: seedReport.id,
        createdAt: Date.now(),
      })
      .mockReturnValue(null);
    let resolveA!: (report: Report) => void;
    let resolveB!: (report: Report) => void;
    mocks.confirmReport
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveA = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveB = resolve;
          }),
      );
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await waitFor(() => expect(mocks.confirmReport).toHaveBeenCalledTimes(1));

    currentAuth = authValue({
      user: { id: 'account-2', email: 'second@example.com' },
    });
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    expect(mocks.confirmReport).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');

    await act(async () => resolveA({ ...seedReport, confirmation_count: 3 }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');

    await act(async () => resolveB({ ...seedReport, confirmation_count: 4 }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('success');
  });

  it('moves the current account confirmation from loading to error', async () => {
    mocks.confirmReport.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Doğrulama gönderilemedi. Lütfen tekrar deneyin.',
    );
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('error');
  });

  it('keeps report B loading when stale report A completes in the same account', async () => {
    mocks.fetchReports.mockResolvedValue([seedReport, otherReport]);
    let resolveA!: (report: Report) => void;
    let resolveB!: (report: Report) => void;
    mocks.confirmReport
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveA = resolve; }),
      )
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveB = resolve; }),
      );
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await user.click(screen.getByRole('button', { name: 'Diğer arızayı seç' }));
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    expect(mocks.confirmReport).toHaveBeenCalledTimes(2);

    await act(async () => resolveA({ ...seedReport, confirmation_count: 3 }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');

    await user.click(screen.getByRole('button', { name: 'Yol arızasını seç' }));
    expect(screen.getByRole('button', { name: 'Doğrulamayı geri al' })).toBeVisible();
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('idle');
    await user.click(screen.getByRole('button', { name: 'Diğer arızayı seç' }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');

    await act(async () => resolveB({ ...otherReport, confirmation_count: 3 }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('success');
    expect(screen.getByRole('region', { name: 'Test arıza popup' })).toHaveTextContent(
      otherReport.id,
    );
  });

  it('shows a pending report as loading after selecting away and back', async () => {
    mocks.fetchReports.mockResolvedValue([seedReport, otherReport]);
    mocks.confirmReport.mockImplementationOnce(() => new Promise(() => undefined));
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await user.click(screen.getByRole('button', { name: 'Diğer arızayı seç' }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('idle');
    await user.click(screen.getByRole('button', { name: 'Yol arızasını seç' }));

    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');
    expect(screen.getByRole('button', { name: 'Bu arıza devam ediyor' })).toBeDisabled();
  });

  it('does not send a duplicate RPC after returning to the same pending report', async () => {
    mocks.fetchReports.mockResolvedValue([seedReport, otherReport]);
    mocks.confirmReport.mockImplementationOnce(() => new Promise(() => undefined));
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await user.click(screen.getByRole('button', { name: 'Diğer arızayı seç' }));
    await user.click(screen.getByRole('button', { name: 'Yol arızasını seç' }));
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));

    expect(mocks.confirmReport).toHaveBeenCalledTimes(1);
  });

  it('keeps interactive B loading when stale resumed A completes in the same account', async () => {
    mocks.fetchReports.mockResolvedValue([seedReport, otherReport]);
    mocks.consumePendingIntent.mockReturnValueOnce({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    let resolveResume!: (report: Report) => void;
    let resolveInteractive!: (report: Report) => void;
    mocks.confirmReport
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveResume = resolve; }),
      )
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveInteractive = resolve; }),
      );
    const user = userEvent.setup();
    render(<IncidentMap />);
    await waitFor(() => expect(mocks.confirmReport).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Diğer arızayı seç' }));
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    expect(mocks.confirmReport).toHaveBeenCalledTimes(2);

    await act(async () => resolveResume({ ...seedReport, confirmation_count: 3 }));
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('loading');
    await act(async () =>
      resolveInteractive({ ...otherReport, confirmation_count: 3 }),
    );
    expect(screen.getByLabelText('Test doğrulama durumu')).toHaveTextContent('success');
  });

  it('does not duplicate pending report A after report B becomes visible', async () => {
    mocks.fetchReports.mockResolvedValue([seedReport, otherReport]);
    mocks.confirmReport
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockImplementationOnce(() => new Promise(() => undefined));
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await user.click(screen.getByRole('button', { name: 'Diğer arızayı seç' }));
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await user.click(screen.getByRole('button', { name: 'Yol arızasını seç' }));
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));

    expect(mocks.confirmReport).toHaveBeenCalledTimes(2);
  });

  it('does not duplicate a pending interactive report during resumed authentication', async () => {
    let currentAuth = authValue();
    mocks.useAuth.mockImplementation(() => currentAuth);
    mocks.confirmReport
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockImplementationOnce(() => new Promise(() => undefined));
    const user = userEvent.setup();
    const view = render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    expect(mocks.confirmReport).toHaveBeenCalledTimes(1);

    currentAuth = authValue({ status: 'loading', user: null });
    view.rerender(<IncidentMap />);
    mocks.consumePendingIntent.mockReturnValueOnce({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    currentAuth = authValue();
    view.rerender(<IncidentMap />);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(2));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.confirmReport).toHaveBeenCalledTimes(1);
  });

  it('allows a later mutation after the original report operation settles', async () => {
    let resolveConfirm!: (report: Report) => void;
    mocks.confirmReport.mockImplementationOnce(
      () => new Promise((resolve) => { resolveConfirm = resolve; }),
    );
    mocks.unconfirmReport.mockResolvedValueOnce(seedReport);
    const user = userEvent.setup();
    render(<IncidentMap />);
    await openSelectedReport(user);
    await user.click(screen.getByRole('button', { name: 'Bu arıza devam ediyor' }));
    await act(async () =>
      resolveConfirm({ ...seedReport, confirmation_count: 3 }),
    );
    await user.click(screen.getByRole('button', { name: 'Doğrulamayı geri al' }));

    expect(mocks.confirmReport).toHaveBeenCalledTimes(1);
    expect(mocks.unconfirmReport).toHaveBeenCalledWith(seedReport.id);
  });

  it('keeps a pending confirmation unconsumed when public reports fail to load', async () => {
    mocks.fetchReports.mockRejectedValue(new Error('offline'));
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    render(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Arıza kayıtları yüklenemedi. Lütfen tekrar deneyin.',
    );
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(1));
    expect(mocks.consumePendingIntent).not.toHaveBeenCalled();
    expect(screen.queryByText('Bu arıza artık kullanılamıyor.')).not.toBeInTheDocument();
    expect(mocks.confirmReport).not.toHaveBeenCalled();
  });

  it('uses account relationship state for delete visibility and clears it on sign-out', async () => {
    mocks.fetchMyReportState.mockResolvedValue({
      confirmedReportIds: [],
      ownedReportIds: [seedReport.id],
    });
    const user = userEvent.setup();
    render(<IncidentMap />);

    await openSelectedReport(user);
    expect(await screen.findByRole('button', { name: 'Kaydı sil' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Çıkış yap' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Kaydı sil' })).not.toBeInTheDocument(),
    );
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('shows callback failure without writing', async () => {
    mocks.consumePendingIntent.mockReturnValue({
      kind: 'confirm',
      reportId: seedReport.id,
      createdAt: Date.now(),
    });
    mocks.useAuth.mockImplementation(() =>
      authValue({
        authReturnFailed: true,
      }),
    );
    render(<IncidentMap />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Giriş tamamlanamadı. Lütfen tekrar deneyin.',
    );
    expect(mocks.clearAuthReturnError).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mocks.fetchMyReportState).toHaveBeenCalledTimes(1));
    expect(mocks.confirmReport).not.toHaveBeenCalled();
    expect(mocks.createReport).not.toHaveBeenCalled();
  });

  it('keeps the form when the daily report limit is reached', async () => {
    mocks.createReport.mockRejectedValue(
      Object.assign(new Error('limit'), { code: 'DAILY_REPORT_LIMIT' }),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    await user.type(screen.getByLabelText('Açıklama'), 'Günlük sınıra takılan arıza');
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Günlük arıza bildirim sınırına ulaştınız.',
    );
    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Günlük sınıra takılan arıza',
    );
  });

  it('keeps the form and explains rejected report input', async () => {
    mocks.createReport.mockRejectedValue(
      Object.assign(new Error('invalid input'), { code: 'INVALID_INPUT' }),
    );
    const user = userEvent.setup();
    render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    await user.type(
      screen.getByLabelText('Açıklama'),
      'Konumu doğrulanamayan su arızası',
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Konumu ve açıklamayı kontrol edip tekrar deneyin.',
    );
    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Konumu doğrulanamayan su arızası',
    );
  });

  it('restores an expired-session draft and asks for photo re-selection after OAuth', async () => {
    mocks.uploadReportPhoto.mockRejectedValue(
      Object.assign(new Error('expired'), { code: 'AUTH_REQUIRED' }),
    );
    const user = userEvent.setup();
    const firstRender = render(<IncidentMap />);

    await user.click(await screen.findByRole('button', { name: 'Arıza Bildir' }));
    await user.click(screen.getByRole('button', { name: 'Haritada konum seç' }));
    await user.selectOptions(screen.getByLabelText('Arıza türü'), 'Road');
    await user.type(screen.getByLabelText('Açıklama'), 'Oturum sonrası yol arızası');
    await user.upload(
      screen.getByLabelText('Fotoğraf ekle (isteğe bağlı)'),
      new File(['photo'], 'road.jpg', { type: 'image/jpeg' }),
    );
    await user.click(screen.getByRole('button', { name: 'Bildirimi gönder' }));

    expect(await screen.findByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
    expect(mocks.uploadReportPhoto).toHaveBeenCalledWith(expect.any(File));
    expect(mocks.createReport).not.toHaveBeenCalled();
    firstRender.unmount();

    mocks.consumePendingIntent.mockReturnValue({
      kind: 'report',
      createdAt: Date.now(),
    });
    render(<IncidentMap />);

    expect(
      await screen.findByRole('dialog', { name: 'Arıza detayları' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Arıza türü')).toHaveValue('Road');
    expect(screen.getByLabelText('Açıklama')).toHaveValue(
      'Oturum sonrası yol arızası',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Güvenlik nedeniyle fotoğrafı yeniden seçmeniz gerekiyor.',
    );
    expect(screen.getByText('Fotoğraf seçin veya çekin')).toBeVisible();
    expect(mocks.flyTo).toHaveBeenCalledWith({ lng: 36.2, lat: 36.2 }, 16);
  });
});
