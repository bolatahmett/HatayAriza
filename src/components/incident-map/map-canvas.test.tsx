import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MapCanvas,
  type MapCanvasHandle,
} from '@/components/incident-map/map-canvas';
import type { Report } from '@/types/report';

const googleState = vi.hoisted(() => ({
  geocode: vi.fn(),
  infoWindowClose: null as null | (() => void),
  infoWindowContent: null as HTMLElement | null,
  infoWindowOpen: vi.fn(),
  importLibraryCalls: [] as string[],
  mapClick: null as null | ((event: {
    latLng: { lat: () => number; lng: () => number };
  }) => void),
  mapContainer: null as HTMLElement | null,
  mapOptions: null as null | Record<string, unknown>,
  currentZoom: 11.5,
  panTo: vi.fn(),
  pinOptions: [] as Array<Record<string, unknown>>,
  setOptions: vi.fn(),
  setMapTypeId: vi.fn(),
  setZoom: vi.fn(),
}));

vi.mock('@googlemaps/js-api-loader', () => {
  class MockMap {
    constructor(container: HTMLElement, options: Record<string, unknown>) {
      googleState.mapContainer = container;
      googleState.mapOptions = options;
      googleState.currentZoom = Number(options.zoom ?? 11.5);
      container.classList.add('google-map-ready');
    }

    addListener(event: string, handler: (event?: unknown) => void) {
      if (event === 'click') {
        googleState.mapClick = handler as typeof googleState.mapClick;
      }
      if (event === 'idle') handler();
      return { remove: vi.fn() };
    }

    getBounds() {
      return { north: 37, south: 35.7, east: 37, west: 35.7 };
    }

    getZoom() {
      return googleState.currentZoom;
    }

    panTo(point: unknown) {
      googleState.panTo(point);
    }

    setZoom(zoom: number) {
      googleState.currentZoom = zoom;
      googleState.setZoom(zoom);
    }

    setMapTypeId(mapType: string) {
      googleState.setMapTypeId(mapType);
    }
  }

  class MockPinElement {
    constructor(
      options: {
        glyph?: HTMLElement;
        glyphSrc?: URL | string | null;
      } = {},
    ) {
      googleState.pinOptions.push(options);
      const element = document.createElement('span');
      element.className = 'mock-google-pin';
      if (options.glyphSrc) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = options.glyphSrc.toString();
        element.append(image);
      }
      Object.defineProperty(element, 'element', {
        get() {
          throw new Error('Deprecated PinElement.element was accessed');
        },
      });
      return element as unknown as MockPinElement;
    }
  }

  class MockInfoWindow {
    private content: HTMLElement | null;

    constructor(options: { content?: HTMLElement } = {}) {
      this.content = options.content ?? null;
      googleState.infoWindowContent = this.content;
    }

    addListener(event: string, handler: () => void) {
      if (event === 'closeclick') googleState.infoWindowClose = handler;
      return { remove: vi.fn() };
    }

    close() {
      this.content?.remove();
    }

    open(options: { anchor?: unknown; map?: MockMap }) {
      googleState.infoWindowOpen(options);
      if (this.content) googleState.mapContainer?.append(this.content);
    }
  }

  class MockAdvancedMarkerElement {
    private content: HTMLElement | null;

    constructor(options: {
      content?: HTMLElement;
      map?: MockMap;
      position?: unknown;
      title?: string;
    }) {
      this.content = options.content ?? null;
      if (this.content) googleState.mapContainer?.append(this.content);
    }

    set map(value: MockMap | null) {
      if (value === null) this.content?.remove();
    }
  }

  return {
    setOptions: googleState.setOptions,
    importLibrary: vi.fn(async (library: string) => {
      googleState.importLibraryCalls.push(library);
      if (library === 'maps') return { InfoWindow: MockInfoWindow, Map: MockMap };
      if (library === 'marker') {
        return {
          AdvancedMarkerElement: MockAdvancedMarkerElement,
          PinElement: MockPinElement,
        };
      }
      if (library === 'geocoding') {
        return {
          Geocoder: class MockGeocoder {
            geocode(request: google.maps.GeocoderRequest) {
              return googleState.geocode(request);
            }
          },
        };
      }
      throw new Error(`Unexpected Google Maps library: ${library}`);
    }),
  };
});

const baseProps = {
  reports: [],
  filter: 'All' as const,
  center: { lng: 36.2, lat: 36.2 },
  selectedLocation: null,
  selectedReportId: null,
  onLocationSelect: vi.fn(),
  onReportSelect: vi.fn(),
  onDeleteReport: vi.fn(),
  onToggleConfirmation: vi.fn(),
  confirmedReportIds: [],
  ownedReportIds: [],
  confirmState: 'idle' as const,
  onMapReady: vi.fn(),
  googleMapsApiKey: 'test-google-key',
};

describe('Google MapCanvas bridge', () => {
  beforeEach(() => {
    googleState.importLibraryCalls = [];
    googleState.geocode.mockReset().mockResolvedValue({ results: [] });
    googleState.infoWindowClose = null;
    googleState.infoWindowContent = null;
    googleState.infoWindowOpen.mockReset();
    googleState.mapClick = null;
    googleState.mapContainer = null;
    googleState.mapOptions = null;
    googleState.currentZoom = 11.5;
    googleState.panTo.mockReset();
    googleState.pinOptions = [];
    googleState.setOptions.mockReset();
    googleState.setMapTypeId.mockReset();
    googleState.setZoom.mockReset();
    baseProps.onLocationSelect.mockReset();
    baseProps.onReportSelect.mockReset();
    baseProps.onDeleteReport.mockReset();
    baseProps.onToggleConfirmation.mockReset();
    baseProps.onMapReady.mockReset();
  });

  it('loads Google Maps lazily with Turkish regional settings', async () => {
    render(<MapCanvas {...baseProps} selectingLocation={false} />);

    await waitFor(() => expect(googleState.mapOptions).not.toBeNull());
    expect(googleState.setOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'test-google-key',
        language: 'tr',
        region: 'TR',
      }),
    );
    expect(googleState.importLibraryCalls).toEqual(['maps', 'marker']);
    expect(googleState.mapOptions).toEqual(
      expect.objectContaining({
        center: { lat: 36.2, lng: 36.2 },
        gestureHandling: 'greedy',
        minZoom: 9,
        maxZoom: 22,
        zoomControl: false,
        zoom: 11.5,
      }),
    );
  });

  it('shows an actionable setup message when the API key is missing', () => {
    render(
      <MapCanvas
        {...baseProps}
        googleMapsApiKey=""
        selectingLocation={false}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Google Maps API anahtarı gerekli',
    );
    expect(googleState.setOptions).not.toHaveBeenCalled();
  });

  it('reads the latest selection state from the initial map click handler', async () => {
    const onLocationSelect = vi.fn();
    const props = { ...baseProps, onLocationSelect };
    const { rerender } = render(
      <MapCanvas {...props} selectingLocation={false} />,
    );
    await waitFor(() => expect(googleState.mapClick).not.toBeNull());
    rerender(<MapCanvas {...props} selectingLocation />);

    act(() => {
      googleState.mapClick?.({
        latLng: { lat: () => 36.21, lng: () => 36.18 },
      });
    });

    expect(onLocationSelect).toHaveBeenCalledWith({
      lng: 36.18,
      lat: 36.21,
    });
  });

  it('keeps imperative map navigation behavior', async () => {
    const mapRef = createRef<MapCanvasHandle>();
    render(
      <MapCanvas
        {...baseProps}
        ref={mapRef}
        selectingLocation={false}
      />,
    );
    await waitFor(() => expect(googleState.mapOptions).not.toBeNull());

    act(() => mapRef.current?.flyTo({ lng: 36.18, lat: 36.21 }, 16));

    expect(googleState.panTo).toHaveBeenCalledWith({
      lng: 36.18,
      lat: 36.21,
    });
    expect(googleState.setZoom).toHaveBeenCalledWith(16);
  });

  it('changes zoom within the extended map limits', async () => {
    const mapRef = createRef<MapCanvasHandle>();
    render(
      <MapCanvas
        {...baseProps}
        ref={mapRef}
        selectingLocation={false}
      />,
    );
    await waitFor(() => expect(googleState.mapOptions).not.toBeNull());

    act(() => mapRef.current?.zoomIn());
    expect(googleState.setZoom).toHaveBeenLastCalledWith(12.5);

    act(() => mapRef.current?.zoomOut());
    expect(googleState.setZoom).toHaveBeenLastCalledWith(11.5);

    googleState.currentZoom = 22;
    act(() => mapRef.current?.zoomIn());
    expect(googleState.setZoom).toHaveBeenLastCalledWith(22);

    googleState.currentZoom = 9;
    act(() => mapRef.current?.zoomOut());
    expect(googleState.setZoom).toHaveBeenLastCalledWith(9);
  });

  it('applies every supported map type through the imperative handle', async () => {
    const mapRef = createRef<MapCanvasHandle>();
    render(
      <MapCanvas
        {...baseProps}
        ref={mapRef}
        selectingLocation={false}
      />,
    );
    await waitFor(() => expect(googleState.mapOptions).not.toBeNull());

    act(() => {
      mapRef.current?.setMapType('roadmap');
      mapRef.current?.setMapType('satellite');
      mapRef.current?.setMapType('terrain');
    });

    expect(googleState.setMapTypeId.mock.calls).toEqual([
      ['roadmap'],
      ['satellite'],
      ['terrain'],
    ]);
  });

  it('searches Turkish addresses with Google Geocoding and normalizes results', async () => {
    googleState.geocode.mockResolvedValue({
      results: [
        {
          formatted_address: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
          geometry: {
            location: { lat: () => 36.1302, lng: () => 36.1458 },
          },
        },
      ],
    });
    const mapRef = createRef<MapCanvasHandle>();
    render(
      <MapCanvas
        {...baseProps}
        ref={mapRef}
        selectingLocation={false}
      />,
    );
    await waitFor(() => expect(googleState.mapOptions).not.toBeNull());

    let results: Awaited<ReturnType<MapCanvasHandle['searchPlaces']>> = [];
    await act(async () => {
      results = (await mapRef.current?.searchPlaces('Harbiye')) ?? [];
    });

    expect(googleState.geocode).toHaveBeenCalledWith(
      expect.objectContaining({
        address: 'Harbiye',
        componentRestrictions: { country: 'TR' },
        region: 'TR',
      }),
    );
    expect(results).toEqual([
      {
        placeName: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
        point: { lat: 36.1302, lng: 36.1458 },
      },
    ]);
  });

  it('renders reports as accessible clickable advanced markers', async () => {
    const onReportSelect = vi.fn();
    const report: Report = {
      id: 'water-1',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Water',
      description: 'Su basıncı düşük.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 3,
      created_at: '2026-07-31T07:00:00.000Z',
      updated_at: '2026-07-31T07:00:00.000Z',
    };
    render(
      <MapCanvas
        {...baseProps}
        onReportSelect={onReportSelect}
        reports={[report]}
        selectingLocation={false}
      />,
    );

    const marker = await screen.findByRole('button', {
      name: /^Su arızası: Su basıncı düşük\./,
    });
    fireEvent.click(marker);

    expect(onReportSelect).toHaveBeenCalledWith('water-1');
  });

  it('renders the category glyph through glyphSrc and selected marker state', async () => {
    const report: Report = {
      id: 'water-1',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Water',
      description: 'Su basıncı düşük.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 3,
      created_at: '2026-07-31T07:00:00.000Z',
      updated_at: '2026-07-31T07:00:00.000Z',
    };
    const props = { ...baseProps, reports: [report], selectingLocation: false };
    const { rerender } = render(<MapCanvas {...props} />);

    const marker = await screen.findByRole('button', {
      name: /^Su arızası: Su basıncı düşük\./,
    });
    const glyphImage = marker.querySelector('img');
    expect(glyphImage).not.toBeNull();
    const glyphSrc = glyphImage?.getAttribute('src') ?? '';
    expect(glyphSrc).toMatch(/^data:image\/svg\+xml,/);
    expect(decodeURIComponent(glyphSrc)).toContain('lucide-droplets');
    expect(decodeURIComponent(glyphSrc)).toContain('stroke="white"');
    expect(googleState.pinOptions[0]).not.toHaveProperty('glyph');
    expect(marker).toHaveAttribute('data-selected', 'false');

    rerender(<MapCanvas {...props} selectedReportId="water-1" />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: /^Su arızası: Su basıncı düşük\./,
        }),
      ).toHaveAttribute('data-selected', 'true'),
    );
  });

  it('shows confirmation count and active duration on open markers only', async () => {
    const openReport: Report = {
      id: 'water-open',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Water',
      description: 'Su basıncı düşük.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 3,
      created_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    };
    const resolvedReport: Report = {
      ...openReport,
      id: 'water-resolved',
      description: 'Çözülmüş su arızası.',
      status: 'RESOLVED',
    };

    render(
      <MapCanvas
        {...baseProps}
        reports={[openReport, resolvedReport]}
        selectingLocation={false}
      />,
    );

    const marker = await screen.findByRole('button', {
      name: 'Su arızası: Su basıncı düşük. 3 doğrulama, 5 sa aktif.',
    });
    expect(marker).toHaveTextContent('✓ 3');
    expect(marker).toHaveTextContent('5 sa');
    expect(
      screen.queryByRole('button', { name: /Çözülmüş su arızası/ }),
    ).not.toBeInTheDocument();
  });

  it('opens selected incident details and actions in a Google Maps popup', async () => {
    const onDeleteReport = vi.fn();
    const onReportSelect = vi.fn();
    const onToggleConfirmation = vi.fn();
    const report: Report = {
      id: 'water-popup',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Water',
      description: 'Park girişinde su borusu patladı.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 3,
      created_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
      device_id: 'owned',
    };

    render(
      <MapCanvas
        {...baseProps}
        onDeleteReport={onDeleteReport}
        onReportSelect={onReportSelect}
        onToggleConfirmation={onToggleConfirmation}
        ownedReportIds={[report.id]}
        reports={[report]}
        selectedReportId={report.id}
        selectingLocation={false}
      />,
    );

    expect(await screen.findByRole('heading', { name: 'Su arızası' })).toBeVisible();
    expect(screen.getByText(report.description)).toBeVisible();
    expect(screen.getByText('Açık')).toBeVisible();
    expect(screen.getByText('5 sa aktif')).toBeVisible();
    expect(screen.getByText('3 kişi doğruladı')).toBeVisible();
    expect(googleState.infoWindowOpen).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: 'Bu arıza devam ediyor' }),
    );
    expect(onToggleConfirmation).toHaveBeenCalledWith(report.id);

    fireEvent.click(screen.getByRole('button', { name: 'Kaydı sil' }));
    expect(onDeleteReport).toHaveBeenCalledWith(report.id);

    act(() => googleState.infoWindowClose?.());
    expect(onReportSelect).toHaveBeenLastCalledWith(null);
  });

  it('updates popup action state without synchronously unmounting a nested React root', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const report: Report = {
      id: 'water-popup-state',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Water',
      description: 'Su arızası sürüyor.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 3,
      created_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    };
    const props = {
      ...baseProps,
      reports: [report],
      selectedReportId: report.id,
      selectingLocation: false,
    };

    const { rerender } = render(<MapCanvas {...props} />);
    await screen.findByRole('button', { name: 'Bu arıza devam ediyor' });

    rerender(<MapCanvas {...props} confirmState="loading" />);
    expect(await screen.findByRole('button', { name: 'Doğrulanıyor…' })).toBeDisabled();

    expect(consoleError.mock.calls.flat().join(' ')).not.toContain(
      'Attempted to synchronously unmount a root',
    );
    consoleError.mockRestore();
  });

  it('shows the setup error when Google rejects authentication', async () => {
    render(<MapCanvas {...baseProps} selectingLocation={false} />);
    await waitFor(() => expect(googleState.mapOptions).not.toBeNull());

    act(() => {
      (
        window as typeof window & { gm_authFailure?: () => void }
      ).gm_authFailure?.();
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Google Maps yüklenemedi',
    );
  });

  it('reattaches report markers when the Map ID changes', async () => {
    const report: Report = {
      id: 'road-1',
      latitude: 36.2067,
      longitude: 36.2027,
      incident_type: 'Road',
      description: 'Yolda çukur var.',
      photo_url: null,
      status: 'OPEN',
      confirmation_count: 1,
      created_at: '2026-07-31T07:00:00.000Z',
      updated_at: '2026-07-31T07:00:00.000Z',
    };
    const props = {
      ...baseProps,
      googleMapsMapId: 'map-one',
      reports: [report],
      selectingLocation: false,
    };
    const { rerender } = render(<MapCanvas {...props} />);
    await screen.findByRole('button', {
      name: /^Yol arızası: Yolda çukur var\./,
    });

    rerender(<MapCanvas {...props} googleMapsMapId="map-two" />);

    await waitFor(() =>
      expect(googleState.mapOptions).toEqual(
        expect.objectContaining({ mapId: 'map-two' }),
      ),
    );
    expect(
      await screen.findByRole('button', {
        name: /^Yol arızası: Yolda çukur var\./,
      }),
    ).toBeInTheDocument();
  });

  it('keeps the map inside the full viewport wrapper', () => {
    const { getByRole } = render(
      <MapCanvas {...baseProps} selectingLocation={false} />,
    );

    const mapElement = getByRole('application', {
      name: 'Hatay arıza haritası',
    });
    expect(mapElement).toHaveClass('h-full', 'w-full');
    expect(mapElement.parentElement).toHaveClass('absolute', 'inset-0');
  });
});
