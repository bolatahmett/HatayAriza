import { describe, expect, it } from 'vitest';
import { getIncidentLabel, INCIDENT_FILTERS } from '@/lib/incident-metadata';
import {
  filterReports,
  formatActiveDuration,
  formatRelativeTime,
  getOpenIncidentCounts,
  getOpenReportsByType,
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

  it('formats active duration for marker labels', () => {
    expect(
      formatActiveDuration('2026-07-30T05:00:00.000Z', NOW),
    ).toBe('5 sa');
    expect(
      formatActiveDuration('2026-07-30T09:45:00.000Z', NOW),
    ).toBe('<1 sa');
    expect(
      formatActiveDuration('2026-07-28T09:00:00.000Z', NOW),
    ).toBe('2 gün');
    expect(formatActiveDuration('geçersiz', NOW)).toBe('Süre bilinmiyor');
  });

  it('counts only open incidents in citizen-facing category order', () => {
    const resolvedWater: Report = {
      ...reports[0],
      id: 'resolved-water',
      status: 'RESOLVED',
    };

    expect(getOpenIncidentCounts([...reports, resolvedWater])).toEqual([
      { type: 'Water', count: 1 },
      { type: 'Road', count: 1 },
    ]);
  });

  it('ranks open incidents by confirmations then newest date without mutating input', () => {
    const rankedReports: Report[] = [
      {
        ...reports[0],
        id: 'least-confirmed',
        confirmation_count: 2,
        created_at: '2026-07-30T09:00:00.000Z',
      },
      {
        ...reports[0],
        id: 'most-confirmed-older',
        confirmation_count: 7,
        created_at: '2026-07-30T08:00:00.000Z',
      },
      {
        ...reports[0],
        id: 'most-confirmed-newer',
        confirmation_count: 7,
        created_at: '2026-07-30T09:30:00.000Z',
      },
      {
        ...reports[0],
        id: 'resolved-most-confirmed',
        status: 'RESOLVED',
        confirmation_count: 99,
      },
      reports[1],
    ];

    expect(
      getOpenReportsByType(rankedReports, 'Water').map((report) => report.id),
    ).toEqual([
      'most-confirmed-newer',
      'most-confirmed-older',
      'least-confirmed',
    ]);
    expect(rankedReports[0].id).toBe('least-confirmed');
  });
});
