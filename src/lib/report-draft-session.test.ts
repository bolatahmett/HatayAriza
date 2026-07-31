import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeReportDraft,
  saveReportDraft,
} from '@/lib/report-draft-session';

describe('report draft session', () => {
  beforeEach(() => sessionStorage.clear());

  it('returns a valid draft only once while preserving photo selection state', () => {
    saveReportDraft(sessionStorage, {
      incidentType: 'Road',
      description: 'Köprü girişinde derin bir çukur var.',
      location: { lng: 36.2, lat: 36.2 },
      hadPhoto: true,
      createdAt: 1_000,
    });

    expect(consumeReportDraft(sessionStorage, 1_500)).toEqual({
      incidentType: 'Road',
      description: 'Köprü girişinde derin bir çukur var.',
      location: { lng: 36.2, lat: 36.2 },
      hadPhoto: true,
      createdAt: 1_000,
    });
    expect(consumeReportDraft(sessionStorage, 1_500)).toBeNull();
  });

  it('rejects a draft older than ten minutes', () => {
    saveReportDraft(sessionStorage, {
      incidentType: 'Water',
      description: 'Su kaçağı var.',
      location: { lng: 36.1, lat: 36.1 },
      hadPhoto: false,
      createdAt: 1_000,
    });

    expect(consumeReportDraft(sessionStorage, 601_001)).toBeNull();
  });

  it('clears malformed serialized drafts', () => {
    sessionStorage.setItem('hatayariza-report-draft-v1', '{broken');

    expect(consumeReportDraft(sessionStorage, 2_000)).toBeNull();
    expect(sessionStorage.getItem('hatayariza-report-draft-v1')).toBeNull();
  });
});
