import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  configured: vi.fn(() => true),
  from: vi.fn(),
  getReportPhotoPublicUrl: vi.fn((path: string) => `https://photos.test/${path}`),
  removeReportPhoto: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: mocks.configured,
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
  },
}));

vi.mock('@/lib/storage', () => ({
  getReportPhotoPublicUrl: mocks.getReportPhotoPublicUrl,
  removeReportPhoto: mocks.removeReportPhoto,
}));

import {
  confirmReport,
  createReport,
  deleteReport,
  fetchMyReportState,
  fetchReports,
  ReportActionError,
  unconfirmReport,
} from '@/lib/reports';

const report = {
  id: 'report-1',
  latitude: 36.2,
  longitude: 36.2,
  incident_type: 'Road' as const,
  description: 'Köprü girişinde derin bir çukur var.',
  photo_url: null,
  status: 'OPEN' as const,
  confirmation_count: 2,
  created_at: '2026-07-31T10:00:00.000Z',
  updated_at: '2026-07-31T10:00:00.000Z',
};

function mockPublicRead(rows = [report]) {
  const order = vi.fn().mockResolvedValue({ data: rows, error: null });
  const select = vi.fn().mockReturnValue({ order });
  mocks.from.mockReturnValue({ select });
  return { order, select };
}

describe('account-based report data layer', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.configured.mockReturnValue(true);
    mocks.from.mockReset();
    mocks.rpc.mockReset();
    mocks.getReportPhotoPublicUrl.mockClear();
    mocks.removeReportPhoto.mockReset().mockResolvedValue(undefined);
  });

  it('reads only public report columns', async () => {
    const { select } = mockPublicRead();

    await expect(fetchReports()).resolves.toEqual([report]);

    const columns = String(select.mock.calls[0]?.[0]);
    expect(columns).not.toContain('user_id');
    expect(columns).not.toContain('email');
  });

  it('creates a report through the server RPC without identity or arbitrary photo URL fields', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ ...report, photo_path: null }], error: null });

    await createReport({
      latitude: 36.2,
      longitude: 36.2,
      incident_type: 'Road',
      description: 'Köprü girişinde derin bir çukur var.',
      photo_path: null,
    });

    expect(mocks.rpc).toHaveBeenCalledWith('create_report', {
      p_description: 'Köprü girişinde derin bir çukur var.',
      p_incident_type: 'Road',
      p_latitude: 36.2,
      p_longitude: 36.2,
      p_photo_path: null,
    });
    expect(mocks.rpc.mock.calls[0]?.[1]).not.toHaveProperty('photo_url');
    expect(mocks.rpc.mock.calls[0]?.[1]).not.toHaveProperty('device_id');
    expect(mocks.rpc.mock.calls[0]?.[1]).not.toHaveProperty('user_id');
  });

  it('turns only an associated opaque photo path into the public report URL', async () => {
    const row = { ...report, photo_url: null, photo_path: 'report-photo.jpg' };
    mockPublicRead([row]);

    const [result] = await fetchReports();

    expect(result.photo_url).toBe('https://photos.test/report-photo.jpg');
    expect(result).not.toHaveProperty('photo_path');
  });

  it('calls account-scoped action RPCs without device tokens', async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: report, error: null })
      .mockResolvedValueOnce({ data: report, error: null })
      .mockResolvedValueOnce({
        data: [{ deleted: true, photo_path: null }],
        error: null,
      });

    await confirmReport('report-1');
    await unconfirmReport('report-1');
    await deleteReport('report-1');

    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'confirm_report', {
      p_report_id: 'report-1',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, 'unconfirm_report', {
      p_report_id: 'report-1',
    });
    expect(mocks.rpc).toHaveBeenNthCalledWith(3, 'delete_own_report', {
      p_report_id: 'report-1',
    });
    expect(Object.keys(mocks.rpc.mock.calls[0]?.[1] ?? {})).toEqual([
      'p_report_id',
    ]);
    expect(Object.keys(mocks.rpc.mock.calls[1]?.[1] ?? {})).toEqual([
      'p_report_id',
    ]);
    expect(Object.keys(mocks.rpc.mock.calls[2]?.[1] ?? {})).toEqual([
      'p_report_id',
    ]);
    expect(mocks.removeReportPhoto).not.toHaveBeenCalled();
  });

  it('attempts owner-authorized Storage cleanup after deleting an associated report', async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ deleted: true, photo_path: 'report-photo.jpg' }],
      error: null,
    });

    await expect(deleteReport('report-1')).resolves.toBeUndefined();

    expect(mocks.removeReportPhoto).toHaveBeenCalledWith('report-photo.jpg');
  });

  it('does not fail an owned report deletion when best-effort photo cleanup fails', async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ deleted: true, photo_path: 'report-photo.jpg' }],
      error: null,
    });
    mocks.removeReportPhoto.mockRejectedValue(new Error('storage offline'));

    await expect(deleteReport('report-1')).resolves.toBeUndefined();
  });

  it('returns the authenticated account relationship state', async () => {
    mocks.rpc.mockResolvedValue({
      data: [
        {
          owned_report_ids: ['owned-1'],
          confirmed_report_ids: ['confirmed-1'],
        },
      ],
      error: null,
    });

    await expect(fetchMyReportState()).resolves.toEqual({
      ownedReportIds: ['owned-1'],
      confirmedReportIds: ['confirmed-1'],
    });
    expect(mocks.rpc).toHaveBeenCalledWith('get_my_report_state');
  });

  it('normalizes a missing account relationship row', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });

    await expect(fetchMyReportState()).resolves.toEqual({
      ownedReportIds: [],
      confirmedReportIds: [],
    });
  });

  it('keeps public demo reads available but rejects unconfigured writes', async () => {
    mocks.configured.mockReturnValue(false);

    const rows = await fetchReports();

    expect(rows.length).toBeGreaterThan(0);
    await expect(confirmReport(rows[0].id)).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
    await expect(unconfirmReport(rows[0].id)).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
    await expect(deleteReport(rows[0].id)).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
    await expect(
      createReport({
        latitude: 36.2,
        longitude: 36.2,
        incident_type: 'Road',
        description: 'Köprü girişinde derin bir çukur var.',
        photo_path: null,
      }),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    await expect(fetchMyReportState()).resolves.toEqual({
      ownedReportIds: [],
      confirmedReportIds: [],
    });
  });

  it('maps the daily report limit to a stable citizen-facing error', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'DAILY_REPORT_LIMIT' },
    });

    await expect(
      createReport({
        latitude: 36.2,
        longitude: 36.2,
        incident_type: 'Road',
        description: 'Köprü girişinde derin bir çukur var.',
        photo_path: null,
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        code: 'DAILY_REPORT_LIMIT',
        message: 'Günlük arıza bildirim sınırına ulaştınız.',
      }),
    );
  });

  it('maps rejected report input to a stable validation error', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '22023', message: 'INVALID_REPORT_INPUT' },
    });

    await expect(
      createReport({
        latitude: 36.2,
        longitude: 36.2,
        incident_type: 'Road',
        description: 'Köprü girişinde derin bir çukur var.',
        photo_path: null,
      }),
    ).rejects.toEqual(
      expect.objectContaining({
        code: 'INVALID_INPUT',
        message: 'Konumu ve açıklamayı kontrol edip tekrar deneyin.',
      }),
    );
  });

  it('maps an expired creation session to an authentication error', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'AUTH_REQUIRED' },
    });

    await expect(
      createReport({
        latitude: 36.2,
        longitude: 36.2,
        incident_type: 'Road',
        description: 'Köprü girişinde derin bir çukur var.',
        photo_path: null,
      }),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
  });

  it.each([
    ['confirm', confirmReport],
    ['unconfirm', unconfirmReport],
    ['delete', deleteReport],
  ] as const)('maps an expired %s session to an authentication error', async (_name, action) => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'AUTH_REQUIRED' },
    });

    await expect(action('report-1')).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
  });

  it('exposes typed action errors', () => {
    const error = new ReportActionError('NETWORK', 'Bağlantı kurulamadı.');

    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('NETWORK');
  });
});
