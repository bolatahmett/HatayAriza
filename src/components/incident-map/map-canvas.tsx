'use client';

import { importLibrary, setOptions } from '@googlemaps/js-api-loader';
import { createPortal } from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getIncidentMetadata } from '@/lib/incident-metadata';
import { IncidentPopup } from '@/components/incident-map/incident-popup';
import { filterReports, formatActiveDuration } from '@/lib/report-view';
import type { IncidentFilter, Report } from '@/types/report';

export type MapPoint = { lng: number; lat: number };

export type MapSearchResult = {
  placeName: string;
  point: MapPoint;
};

export type MapType = 'roadmap' | 'satellite' | 'terrain';

const DEFAULT_ZOOM = 11.5;
const MIN_ZOOM = 9;
const MAX_ZOOM = 22;

export type MapCanvasHandle = {
  flyTo: (center: MapPoint, zoom?: number) => void;
  searchPlaces: (query: string) => Promise<MapSearchResult[]>;
  setMapType: (mapType: MapType) => void;
  zoomIn: () => void;
  zoomOut: () => void;
};

type MapCanvasProps = {
  reports: Report[];
  filter: IncidentFilter;
  center: MapPoint;
  selectingLocation: boolean;
  selectedLocation: MapPoint | null;
  selectedReportId: string | null;
  onLocationSelect: (location: MapPoint) => void;
  onReportSelect: (reportId: string | null) => void;
  onToggleConfirmation: (reportId: string) => void;
  onDeleteReport: (reportId: string) => void;
  confirmState: 'idle' | 'loading' | 'success' | 'error';
  confirmedReportIds: string[];
  ownedReportIds: string[];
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
  reportId: string;
};

type GoogleAuthWindow = Window & {
  gm_authFailure?: () => void;
};

let configuredApiKey: string | null = null;
let googleLibrariesPromise: Promise<GoogleLibraries> | null = null;
const incidentGlyphSrcCache = new Map<
  ReturnType<typeof getIncidentMetadata>['icon'],
  string
>();

function getIncidentGlyphSrc(
  Icon: ReturnType<typeof getIncidentMetadata>['icon'],
) {
  const cachedGlyphSrc = incidentGlyphSrcCache.get(Icon);
  if (cachedGlyphSrc) return cachedGlyphSrc;

  const svg = renderToStaticMarkup(
    <Icon aria-hidden="true" color="white" size={14} strokeWidth={2.6} />,
  );
  const glyphSrc = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  incidentGlyphSrcCache.set(Icon, glyphSrc);
  return glyphSrc;
}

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
      onToggleConfirmation,
      onDeleteReport,
      confirmState,
      confirmedReportIds,
      ownedReportIds,
      onMapReady,
      googleMapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',
      googleMapsMapId = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID ?? 'DEMO_MAP_ID',
    },
    forwardedRef,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<google.maps.Map | null>(null);
    const mapsLibraryRef = useRef<google.maps.MapsLibrary | null>(null);
    const markerLibraryRef = useRef<google.maps.MarkerLibrary | null>(null);
    const geocoderRef = useRef<google.maps.Geocoder | null>(null);
    const selectedMarkerRef =
      useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
    const reportMarkersRef = useRef<MarkerEntry[]>([]);
    const selectingRef = useRef(selectingLocation);
    const locationSelectRef = useRef(onLocationSelect);
    const reportSelectRef = useRef(onReportSelect);
    const toggleConfirmationRef = useRef(onToggleConfirmation);
    const deleteReportRef = useRef(onDeleteReport);
    const readyRef = useRef(onMapReady);
    const initialCenterRef = useRef(center);
    const [readyMap, setReadyMap] = useState<google.maps.Map | null>(null);
    const [loadError, setLoadError] = useState(false);
    const visibleReports = useMemo(
      () => filterReports(reports, filter).filter((report) => report.status === 'OPEN'),
      [reports, filter],
    );
    const selectedPopupReport = visibleReports.find(
      (report) => report.id === selectedReportId,
    );
    const popupContent = useMemo(() => {
      if (!selectedReportId || typeof document === 'undefined') return null;
      return document.createElement('div');
    }, [selectedReportId]);

    useEffect(() => {
      selectingRef.current = selectingLocation;
      locationSelectRef.current = onLocationSelect;
      reportSelectRef.current = onReportSelect;
      toggleConfirmationRef.current = onToggleConfirmation;
      deleteReportRef.current = onDeleteReport;
      readyRef.current = onMapReady;
    }, [
      onDeleteReport,
      onLocationSelect,
      onMapReady,
      onReportSelect,
      onToggleConfirmation,
      selectingLocation,
    ]);

    useImperativeHandle(
      forwardedRef,
      () => ({
        flyTo(nextCenter, zoom = 15) {
          mapRef.current?.panTo(nextCenter);
          mapRef.current?.setZoom(zoom);
        },
        setMapType(mapType) {
          mapRef.current?.setMapTypeId(mapType);
        },
        zoomIn() {
          const map = mapRef.current;
          if (!map) return;
          const zoom = map.getZoom();
          const currentZoom = typeof zoom === 'number' ? zoom : DEFAULT_ZOOM;
          map.setZoom(Math.min(MAX_ZOOM, currentZoom + 1));
        },
        zoomOut() {
          const map = mapRef.current;
          if (!map) return;
          const zoom = map.getZoom();
          const currentZoom = typeof zoom === 'number' ? zoom : DEFAULT_ZOOM;
          map.setZoom(Math.max(MIN_ZOOM, currentZoom - 1));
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
            zoom: DEFAULT_ZOOM,
            minZoom: MIN_ZOOM,
            maxZoom: MAX_ZOOM,
            gestureHandling: 'greedy',
            mapTypeControl: false,
            zoomControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            clickableIcons: false,
            mapId: googleMapsMapId || 'DEMO_MAP_ID',
            backgroundColor: '#e8ede9',
          });
          createdMap = map;
          mapRef.current = map;
          mapsLibraryRef.current = maps;
          markerLibraryRef.current = marker;
          setLoadError(false);
          setReadyMap(map);

          clickListener = map.addListener(
            'click',
            (event: google.maps.MapMouseEvent) => {
              if (selectingRef.current && event.latLng) {
                locationSelectRef.current({
                  lng: event.latLng.lng(),
                  lat: event.latLng.lat(),
                });
                return;
              }
              reportSelectRef.current(null);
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
        mapsLibraryRef.current = null;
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
        const metadata = getIncidentMetadata(report.incident_type);
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'incident-report-marker';
        element.dataset.selected = selected ? 'true' : 'false';
        element.setAttribute(
          'aria-label',
          `${metadata.label} arızası: ${report.description} ${report.confirmation_count} doğrulama, ${formatActiveDuration(report.created_at)} aktif.`,
        );

        const pin = new markerLibrary.PinElement({
          background: metadata.color,
          borderColor: '#ffffff',
          glyphSrc: getIncidentGlyphSrc(metadata.icon),
          glyphColor: '#ffffff',
          scale: 0.95,
        });
        const label = document.createElement('span');
        label.className = 'incident-report-marker__label';
        label.setAttribute('aria-hidden', 'true');
        label.textContent = `✓ ${report.confirmation_count} · ${formatActiveDuration(report.created_at)}`;
        element.append(pin, label);

        const handleClick = (event: Event) => {
          event.stopPropagation();
          reportSelectRef.current(report.id);
        };
        element.addEventListener('click', handleClick);

        const marker = new markerLibrary.AdvancedMarkerElement({
          map,
          position: { lat: report.latitude, lng: report.longitude },
          title: `${metadata.label} arızası`,
          content: element,
          zIndex: selected ? 2 : 1,
        });
        return { element, handleClick, marker, reportId: report.id };
      });

      return () => {
        clearMarkerEntries(reportMarkersRef.current);
        reportMarkersRef.current = [];
      };
    }, [readyMap, selectedReportId, visibleReports]);

    useEffect(() => {
      const map = readyMap;
      const mapsLibrary = mapsLibraryRef.current;
      const markerEntry = reportMarkersRef.current.find(
        (entry) => entry.reportId === selectedReportId,
      );
      if (
        !map ||
        !mapsLibrary ||
        !selectedPopupReport ||
        !markerEntry ||
        !popupContent
      ) {
        return;
      }

      const infoWindow = new mapsLibrary.InfoWindow({
        ariaLabel: `${getIncidentMetadata(selectedPopupReport.incident_type).label} arızası`,
        content: popupContent,
      });
      const closeListener = infoWindow.addListener('closeclick', () => {
        reportSelectRef.current(null);
      });
      infoWindow.open({ anchor: markerEntry.marker, map });

      return () => {
        closeListener.remove();
        infoWindow.close();
      };
    }, [
      popupContent,
      readyMap,
      selectedReportId,
      selectedPopupReport,
    ]);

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
        {popupContent && selectedPopupReport
          ? createPortal(
              <IncidentPopup
                canDelete={ownedReportIds.includes(selectedPopupReport.id)}
                confirmed={confirmedReportIds.includes(
                  selectedPopupReport.id,
                )}
                confirmState={confirmState}
                onDelete={(reportId) => deleteReportRef.current(reportId)}
                onToggleConfirmation={(reportId) =>
                  toggleConfirmationRef.current(reportId)
                }
                report={selectedPopupReport}
              />,
              popupContent,
            )
          : null}
      </div>
    );
  },
);
