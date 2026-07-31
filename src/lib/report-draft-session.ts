import type { IncidentType } from '@/types/report';

export type StoredReportDraft = {
  incidentType: IncidentType;
  description: string;
  location: { lng: number; lat: number };
  hadPhoto: boolean;
  createdAt: number;
};

const REPORT_DRAFT_KEY = 'hatayariza-report-draft-v1';
const REPORT_DRAFT_MAX_AGE_MS = 10 * 60 * 1000;
const INCIDENT_TYPES = new Set<IncidentType>([
  'Water',
  'Electricity',
  'Sewer',
  'Road',
  'Internet',
  'Other',
]);

export function saveReportDraft(storage: Storage, draft: StoredReportDraft): boolean {
  try {
    storage.setItem(REPORT_DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function consumeReportDraft(
  storage: Storage,
  now = Date.now(),
): StoredReportDraft | null {
  try {
    const raw = storage.getItem(REPORT_DRAFT_KEY);
    storage.removeItem(REPORT_DRAFT_KEY);
    if (!raw) return null;

    const value: unknown = JSON.parse(raw);
    if (!isStoredReportDraft(value)) return null;
    if (
      now - value.createdAt > REPORT_DRAFT_MAX_AGE_MS ||
      value.createdAt > now
    ) {
      return null;
    }

    return value;
  } catch {
    try {
      storage.removeItem(REPORT_DRAFT_KEY);
    } catch {}
    return null;
  }
}

export function clearReportDraft(storage: Storage): void {
  try {
    storage.removeItem(REPORT_DRAFT_KEY);
  } catch {}
}

function isStoredReportDraft(value: unknown): value is StoredReportDraft {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;
  const location = candidate.location;
  return (
    typeof candidate.createdAt === 'number' &&
    typeof candidate.description === 'string' &&
    typeof candidate.incidentType === 'string' &&
    INCIDENT_TYPES.has(candidate.incidentType as IncidentType) &&
    !!location &&
    typeof location === 'object' &&
    typeof (location as Record<string, unknown>).lat === 'number' &&
    typeof (location as Record<string, unknown>).lng === 'number' &&
    typeof candidate.hadPhoto === 'boolean'
  );
}
