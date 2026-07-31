import {
  Construction,
  Droplets,
  TriangleAlert,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { IncidentFilter, IncidentType } from '@/types/report';

export type IncidentMetadata = {
  label: string;
  color: string;
  icon: LucideIcon;
};

export const INCIDENT_META: Record<IncidentType, IncidentMetadata> = {
  Water: { label: 'Su', color: '#147d92', icon: Droplets },
  Electricity: { label: 'Elektrik', color: '#d89516', icon: Zap },
  Road: { label: 'Yol', color: '#c95532', icon: Construction },
  Internet: { label: 'İnternet', color: '#6654a3', icon: Wifi },
  Sewer: { label: 'Kanalizasyon', color: '#8a6645', icon: Waves },
  Other: { label: 'Diğer', color: '#68717d', icon: TriangleAlert },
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

export function getIncidentMetadata(type: string): IncidentMetadata {
  return INCIDENT_META[type as IncidentType] ?? INCIDENT_META.Other;
}

export function getIncidentLabel(type: string) {
  return getIncidentMetadata(type).label;
}

export function getIncidentColor(type: string) {
  return getIncidentMetadata(type).color;
}

export function getIncidentIcon(type: string) {
  return getIncidentMetadata(type).icon;
}
