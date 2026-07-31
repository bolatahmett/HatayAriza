import { describe, expect, it } from 'vitest';
import { getIncidentLabel, INCIDENT_FILTERS } from '@/lib/incident-metadata';
import {
  filterReports,
  formatRelativeTime,
  sortReports,
  toReportFeatureCollection,
} from '@/lib/report-view';
import type { Report } from '@/types/report';

const NOW = new Date('2026-07-30T10:00:00.000Z');

const reports: Report[] = [
  {
    id: 'water',
    latitude: 36.2067,
    longitude: 36.2027,
    incident_type: 'Water',
    description: 'Su basıncı düşük.',
    photo_url: null,
    status: 'OPEN',
    confirmation_count: 3,
    created_at: '2026-07-30T09:55:00.000Z',
    updated_at: '2026-07-30T09:55:00.000Z',
    device_id: 'device-water',
  },
  {
    id: 'road',
    latitude: 36.215,
    longitude: 36.171,
    incident_type: 'Road',
    description: 'Yolda çukur var.',
    photo_url: null,
    status: 'OPEN',
    confirmation_count: 8,
    created_at: '2026-07-29T10:00:00.000Z',
    updated_at: '2026-07-29T10:00:00.000Z',
    device_id: 'device-road',
  },
];

describe('incident metadata', () => {
  it('uses Turkish labels in the citizen-facing filter order', () => {
    expect(getIncidentLabel('Water')).toBe('Su');
    expect(INCIDENT_FILTERS.map((item) => item.value)).toEqual([
      'All',
      'Water',
      'Electricity',
      'Road',
      'Internet',
      'Sewer',
      'Other',
    ]);
  });
});

describe('report view helpers', () => {
  it('filters by incident and sorts without mutating the source list', () => {
    expect(filterReports(reports, 'Road').map((report) => report.id)).toEqual([
      'road',
    ]);
    expect(sortReports(reports, 'confirmed').map((report) => report.id)).toEqual([
      'road',
      'water',
    ]);
    expect(reports.map((report) => report.id)).toEqual(['water', 'road']);
  });

  it('creates map-ready GeoJSON using longitude before latitude', () => {
    const collection = toReportFeatureCollection([reports[0]]);

    expect(collection).toMatchObject({
      type: 'FeatureCollection',
      features: [
        {
          geometry: {
            type: 'Point',
            coordinates: [36.2027, 36.2067],
          },
          properties: {
            id: 'water',
            incidentType: 'Water',
            color: '#147d92',
            confirmationCount: 3,
          },
        },
      ],
    });
  });

  it('formats relative time in concise Turkish', () => {
    expect(formatRelativeTime(reports[0].created_at, NOW)).toBe('5 dk önce');
  });
});
