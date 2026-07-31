'use client';

import * as maplibregl from 'maplibre-gl';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import {
  getIncidentColor,
  getIncidentLabel,
} from '@/lib/incident-metadata';
import { filterReports } from '@/lib/report-view';
import type { IncidentFilter, Report } from '@/types/report';
import 'maplibre-gl/dist/maplibre-gl.css';

export type MapPoint = { lng: number; lat: number };

export type MapCanvasHandle = {
  flyTo: (center: MapPoint, zoom?: number) => void;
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
};

const BASE_MAP_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    cartoVoyager: {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      minzoom: 0,
      maxzoom: 20,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap katkıda bulunanlar</a> © <a href="https://carto.com/attributions">CARTO</a>',
    },
  },
  layers: [
    {
      id: 'carto-voyager',
      type: 'raster',
      source: 'cartoVoyager',
    },
  ],
};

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
    },
    forwardedRef,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const selectedMarkerRef = useRef<maplibregl.Marker | null>(null);
    const reportMarkersRef = useRef<maplibregl.Marker[]>([]);
    const selectingRef = useRef(selectingLocation);
    const locationSelectRef = useRef(onLocationSelect);
    const reportSelectRef = useRef(onReportSelect);
    const readyRef = useRef(onMapReady);
    const initialCenterRef = useRef(center);
    const visibleReports = useMemo(
      () => filterReports(reports, filter),
      [reports, filter],
    );
    useEffect(() => {
      selectingRef.current = selectingLocation;
      locationSelectRef.current = onLocationSelect;
      reportSelectRef.current = onReportSelect;
      readyRef.current = onMapReady;
    }, [
      onLocationSelect,
      onMapReady,
      onReportSelect,
      selectingLocation,
    ]);

    useImperativeHandle(
      forwardedRef,
      () => ({
        flyTo(nextCenter, zoom = 15) {
          mapRef.current?.flyTo({
            center: [nextCenter.lng, nextCenter.lat],
            zoom,
            essential: true,
          });
        },
      }),
      [],
    );

    useEffect(() => {
      if (!containerRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: BASE_MAP_STYLE,
        center: [initialCenterRef.current.lng, initialCenterRef.current.lat],
        zoom: 11.5,
        minZoom: 11,
        maxZoom: 17,
        attributionControl: {},
        dragPan: true,
        scrollZoom: true,
        touchZoomRotate: true,
      });
      mapRef.current = map;
      const resizeMap = () => map.resize();
      window.addEventListener('resize', resizeMap);

      const handleMapClick = (event: maplibregl.MapMouseEvent) => {
        if (!selectingRef.current) return;
        locationSelectRef.current({
          lng: event.lngLat.lng,
          lat: event.lngLat.lat,
        });
      };

      map.on('load', () => {
        map.resize();
        readyRef.current?.();
      });
      map.on('click', handleMapClick);

      return () => {
        reportMarkersRef.current.forEach((marker) => marker.remove());
        reportMarkersRef.current = [];
        selectedMarkerRef.current?.remove();
        selectedMarkerRef.current = null;
        window.removeEventListener('resize', resizeMap);
        map.remove();
        mapRef.current = null;
      };
    }, []);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      reportMarkersRef.current.forEach((marker) => marker.remove());
      reportMarkersRef.current = visibleReports.map((report) => {
        const marker = new maplibregl.Marker({
          color: getIncidentColor(report.incident_type),
          scale: report.id === selectedReportId ? 0.9 : 0.72,
        })
          .setLngLat([report.longitude, report.latitude])
          .addTo(map);
        const element = marker.getElement();
        const selectReport = (event: Event) => {
          event.stopPropagation();
          reportSelectRef.current(report.id);
        };
        const selectReportFromKeyboard = (event: KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          selectReport(event);
        };
        element.classList.add('incident-report-marker');
        element.dataset.selected =
          report.id === selectedReportId ? 'true' : 'false';
        element.setAttribute('role', 'button');
        element.setAttribute('tabindex', '0');
        element.setAttribute(
          'aria-label',
          `${getIncidentLabel(report.incident_type)} arızası: ${report.description}`,
        );
        element.addEventListener('click', selectReport);
        element.addEventListener('keydown', selectReportFromKeyboard);
        return marker;
      });

      return () => {
        reportMarkersRef.current.forEach((marker) => marker.remove());
        reportMarkersRef.current = [];
      };
    }, [selectedReportId, visibleReports]);

    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      map.getCanvas().style.cursor = selectingLocation ? 'crosshair' : '';
    }, [selectingLocation]);

    useEffect(() => {
      const map = mapRef.current;
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
      if (!map || !selectedLocation) return;

      const markerNode = document.createElement('div');
      markerNode.className =
        'size-5 rounded-full border-[3px] border-white bg-terracotta shadow-lg';
      selectedMarkerRef.current = new maplibregl.Marker({ element: markerNode })
        .setLngLat([selectedLocation.lng, selectedLocation.lat])
        .addTo(map);
    }, [selectedLocation]);

    return (
      <div className="absolute inset-0 bg-mist">
        <div
          aria-label="Hatay arıza haritası"
          className="h-full w-full"
          ref={containerRef}
          role="application"
        />
      </div>
    );
  },
);
