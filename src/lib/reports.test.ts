import { beforeEach, describe, expect, it } from 'vitest';
import {
  confirmReport,
  createReport,
  deleteReport,
  fetchReports,
  getConfirmedReportIds,
  getOwnedReportIds,
  ReportActionError,
  unconfirmReport,
} from '@/lib/reports';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_DEVICE_ID = '22222222-2222-4222-8222-222222222222';

describe('local report confirmations', () => {
  beforeEach(async () => {
    localStorage.clear();
    await fetchReports();
  });

  it('increments a report once per device', async () => {
    const updated = await confirmReport('demo-water-1', DEVICE_ID);

    expect(updated.confirmation_count).toBe(4);
    await expect(
      confirmReport('demo-water-1', DEVICE_ID),
    ).rejects.toMatchObject({
      code: 'ALREADY_CONFIRMED',
    });

    const confirmedByAnotherDevice = await confirmReport(
      'demo-water-1',
      OTHER_DEVICE_ID,
    );
    expect(confirmedByAnotherDevice.confirmation_count).toBe(5);
  });

  it('enforces the per-device daily limit before writing', async () => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(
      'hatayariza-confirmation-daily-v2',
      JSON.stringify({ [`${DEVICE_ID}:${today}`]: 50 }),
    );

    await expect(
      confirmReport('demo-road-1', DEVICE_ID),
    ).rejects.toMatchObject({
      code: 'DAILY_LIMIT',
    });

    const reports = await fetchReports();
    expect(
      reports.find((report) => report.id === 'demo-road-1')
        ?.confirmation_count,
    ).toBe(2);
  });

  it('returns a typed not-found error', async () => {
    await expect(confirmReport('missing', DEVICE_ID)).rejects.toEqual(
      expect.objectContaining({
        code: 'NOT_FOUND',
      }),
    );
  });

  it('exposes stable public action error codes', () => {
    const error = new ReportActionError(
      'NETWORK',
      'Bağlantı kurulamadı.',
    );

    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('NETWORK');
  });

  it('allows a citizen to take back their own confirmation', async () => {
    await confirmReport('demo-water-1', DEVICE_ID);

    const updated = await unconfirmReport('demo-water-1', DEVICE_ID);

    expect(updated.confirmation_count).toBe(3);
    expect(getConfirmedReportIds(DEVICE_ID)).not.toContain('demo-water-1');
    await expect(
      unconfirmReport('demo-water-1', DEVICE_ID),
    ).rejects.toMatchObject({ code: 'NOT_CONFIRMED' });
  });

  it('allows only the creating device to delete its report', async () => {
    const created = await createReport({
      latitude: 36.2,
      longitude: 36.2,
      incident_type: 'Road',
      description: 'Köprü girişinde derin bir çukur var.',
      photo_url: null,
      status: 'OPEN',
      device_id: DEVICE_ID,
    });

    expect(getOwnedReportIds(DEVICE_ID)).toContain(created.id);
    await expect(
      deleteReport(created.id, OTHER_DEVICE_ID),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await deleteReport(created.id, DEVICE_ID);
    expect(getOwnedReportIds(DEVICE_ID)).not.toContain(created.id);
    expect((await fetchReports()).some((report) => report.id === created.id)).toBe(
      false,
    );
  });
});
