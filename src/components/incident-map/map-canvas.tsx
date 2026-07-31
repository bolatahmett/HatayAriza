'use client';

import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getIncidentColor,
  getIncidentLabel,
} from '@/lib/incident-metadata';
import { filterReports } from '@/lib/report-view';
import type { IncidentFilter, Report } from '@/types/report';

export type MapPoint = { lng: number; lat: number };

export type MapSearchResult = {
  placeName: string;
  point: MapPoint;
};

export type MapCanvasHandle = {
  flyTo: (center: MapPoint, zoom?: number) => void;
  searchPlaces: (query: string) => Promise<MapSearchResult[]>;
};

type MapCanvasProps = {
  reports: Report[];
  filter: IncidentFilter;
  center: MapPoint;
  selectingLocation: boolean;
  selectedLocation: MapPoint | null;
  selectedReportId: string | null;
  onLocationSelect: (location: MapPoint) => void;
  onReportSelect: (reportId: string) => void;
  onMapReady?: () => void;
  googleMapsApiKey?: string;
  googleMapsMapId?: string;
};

type GoogleLibraries = {
  maps: google.maps.MapsLibrary;
  marker: google.maps.MarkerLibrary;
};

type MarkerEntry = {
  element: HTMLElement;
  handleClick: (event: Event) => void;
  marker: google.maps.marker.AdvancedMarkerElement;
};

type GoogleAuthWindow = Window & {
  gm_authFailure?: () => void;
};

let configuredApiKey: string | null = null;
let googleLibrariesPromise: Promise<GoogleLibraries> | null = null;

function loadGoogleMaps(apiKey: string) {
  if (configuredApiKey && configuredApiKey !== apiKey) {
    return Promise.reject(
      new Error('Google Maps farklı bir API anahtarıyla zaten yüklendi.'),
    );
  }

  if (!configuredApiKey) {
    configuredApiKey = apiKey;
    setOptions({
      key: apiKey,
      language: 'tr',
      region: 'TR',
      v: 'weekly',
    });
  }

  if (!googleLibrariesPromise) {
    const loadPromise = Promise.all([
      importLibrary('maps') as Promise<google.maps.MapsLibrary>,
      importLibrary('marker') as Promise<google.maps.MarkerLibrary>,
    ]).then(([maps, marker]) => ({ maps, marker }));
    googleLibrariesPromise = loadPromise;
    void loadPromise.catch(() => {
      if (googleLibrariesPromise === loadPromise) {
        googleLibrariesPromise = null;
      }
    });
  }

  return googleLibrariesPromise;
}

function clearMarkerEntries(entries: MarkerEntry[]) {
  entries.forEach(({ element, handleClick, marker }) => {
    element.removeEventListener('click', handleClick);
    marker.map = null;
  });
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(
  function MapCanvas(
    {
      reports,
      filter,
      center,
      selectingLocation,
      selectedLocation,
      selectedReportId,
      onLocationSelect,
      onReportSelect,
      onMapReady,
      googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
      googleMapsMapId = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID ?? 'DEMO_MAP_ID',
    },
    forwardedRef,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<google.maps.Map | null>(null);
    const markerLibraryRef = useRef<google.maps.MarkerLibrary | null>(null);
    const geocoderRef = useRef<google.maps.Geocoder | null>(null);
    const selectedMarkerRef =
      useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
    const reportMarkersRef = useRef<MarkerEntry[]>([]);
    const selectingRef = useRef(selectingLocation);
    const locationSelectRef = useRef(onLocationSelect);
    const reportSelectRef = useRef(onReportSelect);
    const readyRef = useRef(onMapReady);
    const initialCenterRef = useRef(center);
    const [readyMap, setReadyMap] = useState<google.maps.Map | null>(null);
    const [loadError, setLoadError] = useState(false);
    const visibleReports = useMemo(
      () => filterReports(reports, filter),
      [reports, filter],
    );

    useEffect(() => {
      selectingRef.current = selectingLocation;
      locationSelectRef.current = onLocationSelect;
      reportSelectRef.current = onReportSelect;
      readyRef.current = onMapReady;
    }, [onLocationSelect, onMapReady, onReportSelect, selectingLocation]);

    useImperativeHandle(
      forwardedRef,
      () => ({
        flyTo(nextCenter, zoom = 15) {
          mapRef.current?.panTo(nextCenter);
          mapRef.current?.setZoom(zoom);
        },
        async searchPlaces(query) {
          const map = mapRef.current;
          if (!map) throw new Error('Google Maps henüz hazır değil.');

          if (!geocoderRef.current) {
            const { Geocoder } = (await importLibrary(
              'geocoding',
            )) as google.maps.GeocodingLibrary;
            geocoderRef.current = new Geocoder();
          }

          const bounds = map.getBounds();
          const { results } = await geocoderRef.current.geocode({
            address: query,
            componentRestrictions: { country: 'TR' },
            region: 'TR',
            ...(bounds ? { bounds } : {}),
          });

          return results.slice(0, 5).flatMap((result) => {
            const lat = result.geometry.location.lat();
            const lng = result.geometry.location.lng();
            if (!result.formatted_address || !Number.isFinite(lat + lng)) {
              return [];
            }
            return [
              {
                placeName: result.formatted_address,
                point: { lat, lng },
              },
            ];
          });
        },
      }),
      [],
    );

    useEffect(() => {
      const container = containerRef.current;
      if (!container || !googleMapsApiKey) return;

      let cancelled = false;
      let authenticationFailed = false;
      let createdMap: google.maps.Map | null = null;
      let clickListener: google.maps.MapsEventListener | null = null;
      let idleListener: google.maps.MapsEventListener | null = null;
      const authWindow = window as GoogleAuthWindow;
      const previousAuthFailure = authWindow.gm_authFailure;
      const handleAuthFailure = () => {
        authenticationFailed = true;
        previousAuthFailure?.();
        if (cancelled) return;
        setReadyMap(null);
        setLoadError(true);
      };
      authWindow.gm_authFailure = handleAuthFailure;

      void loadGoogleMaps(googleMapsApiKey)
        .then(({ maps, marker }) => {
          if (cancelled || authenticationFailed) return;

          const map = new maps.Map(container, {
            center: {
              lat: initialCenterRef.current.lat,
              lng: initialCenterRef.current.lng,
            },
            zoom: 11.5,
            minZoom: 11,
            maxZoom: 17,
            gestureHandling: 'greedy',
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            clickableIcons: false,
            mapId: googleMapsMapId || 'DEMO_MAP_ID',
            backgroundColor: '#e8ede9',
          });
          createdMap = map;
          mapRef.current = map;
          markerLibraryRef.current = marker;
          setLoadError(false);
          setReadyMap(map);

          clickListener = map.addListener(
            'click',
            (event: google.maps.MapMouseEvent) => {
              if (!selectingRef.current || !event.latLng) return;
              locationSelectRef.current({
                lng: event.latLng.lng(),
                lat: event.latLng.lat(),
              });
            },
          );

          let readyNotified = false;
          idleListener = map.addListener('idle', () => {
            if (readyNotified) return;
            readyNotified = true;
            readyRef.current?.();
          });
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          console.error('Google Maps yüklenemedi:', error);
          setReadyMap(null);
          setLoadError(true);
        });

      return () => {
        cancelled = true;
        if (authWindow.gm_authFailure === handleAuthFailure) {
          authWindow.gm_authFailure = previousAuthFailure;
        }
        clickListener?.remove();
        idleListener?.remove();
        clearMarkerEntries(reportMarkersRef.current);
        reportMarkersRef.current = [];
        if (selectedMarkerRef.current) {
          selectedMarkerRef.current.map = null;
        }
        selectedMarkerRef.current = null;
        mapRef.current = null;
        markerLibraryRef.current = null;
        geocoderRef.current = null;
        setReadyMap((currentMap) =>
          currentMap === createdMap ? null : currentMap,
        );
        container.replaceChildren();
      };
    }, [googleMapsApiKey, googleMapsMapId]);

    useEffect(() => {
      const map = readyMap;
      const markerLibrary = markerLibraryRef.current;
      if (!map || !markerLibrary) return;

      clearMarkerEntries(reportMarkersRef.current);
      reportMarkersRef.current = visibleReports.map((report) => {
        const selected = report.id === selectedReportId;
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'incident-report-marker';
        element.dataset.selected = selected ? 'true' : 'false';
        element.setAttribute(
          'aria-label',
          `${getIncidentLabel(report.incident_type)} arızası: ${report.description}`,
        );

        const pin = new markerLibrary.PinElement({
          background: getIncidentColor(report.incident_type),
          borderColor: '#ffffff',
          glyphColor: '#ffffff',
          scale: selected ? 1.15 : 0.95,
        });
        element.append(pin);

        const handleClick = (event: Event) => {
          event.stopPropagation();
          reportSelectRef.current(report.id);
        };
        element.addEventListener('click', handleClick);

        const marker = new markerLibrary.AdvancedMarkerElement({
          map,
          position: { lat: report.latitude, lng: report.longitude },
          title: `${getIncidentLabel(report.incident_type)} arızası`,
          content: element,
          zIndex: selected ? 2 : 1,
        });
        return { element, handleClick, marker };
      });

      return () => {
        clearMarkerEntries(reportMarkersRef.current);
        reportMarkersRef.current = [];
      };
    }, [readyMap, selectedReportId, visibleReports]);

    useEffect(() => {
      if (!containerRef.current) return;
      containerRef.current.dataset.selecting = selectingLocation
        ? 'true'
        : 'false';
    }, [selectingLocation]);

    useEffect(() => {
      const map = readyMap;
      const markerLibrary = markerLibraryRef.current;
      if (selectedMarkerRef.current) {
        selectedMarkerRef.current.map = null;
      }
      selectedMarkerRef.current = null;
      if (!map || !markerLibrary || !selectedLocation) return;

      const markerNode = document.createElement('div');
      markerNode.className = 'selected-location-marker';
      markerNode.setAttribute('aria-label', 'Seçilen arıza konumu');
      selectedMarkerRef.current = new markerLibrary.AdvancedMarkerElement({
        map,
        position: { lat: selectedLocation.lat, lng: selectedLocation.lng },
        title: 'Seçilen arıza konumu',
        content: markerNode,
        zIndex: 3,
      });

      return () => {
        if (selectedMarkerRef.current) {
          selectedMarkerRef.current.map = null;
        }
        selectedMarkerRef.current = null;
      };
    }, [readyMap, selectedLocation]);

    const status = !googleMapsApiKey
      ? 'Google Maps API anahtarı gerekli. NEXT_PUBLIC_GOOGLE_MAPS_API_KEY değişkenini ekleyin.'
      : loadError
        ? 'Google Maps yüklenemedi. API anahtarını, alan adı kısıtlamalarını ve etkin API’yi kontrol edin.'
        : !readyMap
          ? 'Google Maps hazırlanıyor…'
          : null;

    return (
      <div className="absolute inset-0 bg-mist">
        <div
          aria-label="Hatay arıza haritası"
          className="h-full w-full"
          ref={containerRef}
          role="application"
        />
        {status ? (
          <div
            className="pointer-events-none absolute inset-0 grid place-items-center bg-mist/90 px-6 text-center"
            role={loadError ? 'alert' : 'status'}
          >
            <p className="max-w-md rounded-2xl border border-ink/10 bg-white px-5 py-4 text-sm font-semibold text-ink shadow-lg">
              {status}
            </p>
          </div>
        ) : null}
      </div>
    );
  },
);
