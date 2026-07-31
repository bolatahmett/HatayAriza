import {
  Construction,
  Droplets,
  TriangleAlert,
  Waves,
  Wifi,
  Zap,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';
import {
  INCIDENT_META,
  getIncidentMetadata,
} from '@/lib/incident-metadata';

describe('incident metadata', () => {
  it('maps every incident type to its approved icon', () => {
    expect(INCIDENT_META.Water.icon).toBe(Droplets);
    expect(INCIDENT_META.Electricity.icon).toBe(Zap);
    expect(INCIDENT_META.Road.icon).toBe(Construction);
    expect(INCIDENT_META.Internet.icon).toBe(Wifi);
    expect(INCIDENT_META.Sewer.icon).toBe(Waves);
    expect(INCIDENT_META.Other.icon).toBe(TriangleAlert);
  });

  it('falls back to Other for an unknown runtime value', () => {
    expect(getIncidentMetadata('Unknown')).toBe(INCIDENT_META.Other);
  });
});
