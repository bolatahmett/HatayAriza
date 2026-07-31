import { getIncidentColor } from '@/lib/incident-metadata';
import type {
  IncidentFilter,
  Report,
  ReportSort,
} from '@/types/report';

export function filterReports(reports: Report[], filter: IncidentFilter) {
  if (filter === 'All') return [...reports];
  return reports.filter((report) => report.incident_type === filter);
}

export function sortReports(reports: Report[], sort: ReportSort) {
  const sorted = [...reports];

  if (sort === 'confirmed') {
    return sorted.sort(
      (left, right) => right.confirmation_count - left.confirmation_count,
    );
  }

  const direction = sort === 'oldest' ? 1 : -1;
  return sorted.sort(
    (left, right) =>
      direction *
      (new Date(left.created_at).getTime() -
        new Date(right.created_at).getTime()),
  );
}

export function toReportFeatureCollection(reports: Report[]) {
  return {
    type: 'FeatureCollection' as const,
    features: reports.map((report) => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [report.longitude, report.latitude],
      },
      properties: {
        id: report.id,
        incidentType: report.incident_type,
        color: getIncidentColor(report.incident_type),
        weight: Math.min(report.confirmation_count + 1, 5),
        description: report.description,
        createdAt: report.created_at,
        photoUrl: report.photo_url,
        status: report.status,
        confirmationCount: report.confirmation_count,
      },
    })),
  };
}

export function formatRelativeTime(
  isoDate: string,
  now: Date = new Date(),
): string {
  const timestamp = new Date(isoDate).getTime();
  if (!Number.isFinite(timestamp)) return 'Tarih bilinmiyor';

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - timestamp) / 1000),
  );
  if (elapsedSeconds < 60) return 'Az önce';

  const minutes = Math.floor(elapsedSeconds / 60);
  if (minutes < 60) return `${minutes} dk önce`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;

  const days = Math.floor(hours / 24);
  return `${days} gün önce`;
}
