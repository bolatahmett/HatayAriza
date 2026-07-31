import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MapCanvas } from '@/components/incident-map/map-canvas';
import type { Report } from '@/types/report';

const mapState = vi.hoisted(() => ({
  mapClick: null as null | ((event: { lngLat: { lng: number; lat: number } }) => void),
  mapOptions: null as null | Record<string, unknown>,
  mapContainer: null as HTMLElement | null,
}));

vi.mock('maplibre-gl', () => {
  class MockMap {
    constructor(options: Record<string, unknown>) {
      mapState.mapOptions = options;
      const container = options.container;
      if (container instanceof HTMLElement) {
        container.classList.add('maplibregl-map');
        mapState.mapContainer = container;
      }
    }

    on(
      event: string,
      layerOrHandler: string | (() => void),
      maybeHandler?: () => void,
    ) {
      const handler =
        typeof layerOrHandler === 'function' ? layerOrHandler : maybeHandler;
      if (event === 'load') handler?.();
      if (event === 'click' && typeof layerOrHandler === 'function') {
        mapState.mapClick = layerOrHandler as typeof mapState.mapClick;
      }
      return this;
    }

    getCanvas() {
      return { style: { cursor: '' } };
    }
    flyTo() {}
    resize() {}
    remove() {}
  }

  class MockMarker {
    private readonly element = document.createElement('div');

    setLngLat() {
      return this;
    }
    addTo() {
      mapState.mapContainer?.append(this.element);
      return this;
    }
    getElement() {
      return this.element;
    }
    remove() {}
  }

  return {
    Map: MockMap,
    Marker: MockMarker,
  };
});

describe('MapCanvas event bridge', () => {
  beforeEach(() => {
    mapState.mapClick = null;
    mapState.mapOptions = null;
    mapState.mapContainer = null;
  });

  it('reads the latest selecting state from the initial map click handler', () => {
    const onLocationSelect = vi.fn();
    const props = {
      reports: [],
      filter: 'All' as const,
      center: { lng: 36.2, lat: 36.2 },
      selectedLocation: null,
      selectedReportId: null,
      onLocationSelect,
      onReportSelect: vi.fn(),
      onMapReady: vi.fn(),
    };

    const { rerender } = render(
      <MapCanvas {...props} selectingLocation={false} />,
    );
    rerender(<MapCanvas {...props} selectingLocation />);

    act(() => {
      mapState.mapClick?.({ lngLat: { lng: 36.18, lat: 36.21 } });
    });

    expect(onLocationSelect).toHaveBeenCalledWith({
      lng: 36.18,
      lat: 36.21,
    });
  });

  it('loads keyless hosted CARTO tiles and keeps panning enabled', () => {
    mapState.mapOptions = null;
    const props = {
      reports: [],
      filter: 'All' as const,
      center: { lng: 36.2, lat: 36.2 },
      selectedLocation: null,
      selectedReportId: null,
      onLocationSelect: vi.fn(),
      onReportSelect: vi.fn(),
      onMapReady: vi.fn(),
    };

    render(<MapCanvas {...props} selectingLocation={false} />);

    expect(mapState.mapOptions).toEqual(
      expect.objectContaining({
        dragPan: true,
        style: expect.objectContaining({
          version: 8,
          sources: expect.objectContaining({
            cartoVoyager: expect.objectContaining({
              type: 'raster',
              tiles: [
                'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
              ],
            }),
          }),
        }),
      }),
    );
  });

  it('keeps the MapLibre element inside an absolute viewport wrapper', () => {
    const { getByRole } = render(
      <MapCanvas
        center={{ lng: 36.2, lat: 36.2 }}
        filter="All"
        onLocationSelect={vi.fn()}
        onReportSelect={vi.fn()}
        reports={[]}
        selectedLocation={null}
        selectedReportId={null}
        selectingLocation={false}
      />,
    );

    const mapElement = getByRole('application', {
      name: 'Hatay arıza haritası',
    });

    expect(mapElement).toHaveClass('h-full', 'w-full');
    expect(mapElement.parentElement).toHaveClass('absolute', 'inset-0');
  });

  it('renders each report as a clickable marker independently from map sources', () => {
    const onReportSelect = vi.fn();
    const props = {
      center: { lng: 36.2, lat: 36.2 },
      filter: 'All' as const,
      onLocationSelect: vi.fn(),
      onReportSelect,
      selectedLocation: null,
      selectedReportId: null,
      selectingLocation: false,
    };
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

    render(<MapCanvas {...props} reports={[report]} />);

    const marker = screen.getByRole('button', {
      name: 'Su arızası: Su basıncı düşük.',
    });
    fireEvent.click(marker);

    expect(onReportSelect).toHaveBeenCalledWith('water-1');
  });
});
