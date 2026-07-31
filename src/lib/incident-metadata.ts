import type { IncidentFilter, IncidentType } from '@/types/report';

type IncidentMetadata = {
  label: string;
  color: string;
};

export const INCIDENT_META: Record<IncidentType, IncidentMetadata> = {
  Water: { label: 'Su', color: '#147d92' },
  Electricity: { label: 'Elektrik', color: '#d89516' },
  Road: { label: 'Yol', color: '#c95532' },
  Internet: { label: 'İnternet', color: '#6654a3' },
  Sewer: { label: 'Kanalizasyon', color: '#8a6645' },
  Other: { label: 'Diğer', color: '#68717d' },
};

export const INCIDENT_FILTERS: ReadonlyArray<{
  value: IncidentFilter;
  label: string;
}> = [
  { value: 'All', label: 'Tümü' },
  ...(
    [
      'Water',
      'Electricity',
      'Road',
      'Internet',
      'Sewer',
      'Other',
    ] satisfies IncidentType[]
  ).map((value) => ({ value, label: INCIDENT_META[value].label })),
];

export function getIncidentLabel(type: IncidentType) {
  return INCIDENT_META[type].label;
}

export function getIncidentColor(type: IncidentType) {
  return INCIDENT_META[type].color;
}
