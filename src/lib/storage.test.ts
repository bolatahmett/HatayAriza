import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  configured: vi.fn(() => true),
  from: vi.fn(),
  getPublicUrl: vi.fn(),
  remove: vi.fn(),
  rpc: vi.fn(),
  upload: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: mocks.configured,
  supabase: {
    rpc: mocks.rpc,
    storage: {
      from: mocks.from,
    },
  },
}));

import {
  getReportPhotoPublicUrl,
  removeReportPhoto,
  uploadReportPhoto,
} from '@/lib/storage';

const reservedPath = 'report-12345678-1234-4234-8234-123456789abc.jpg';

describe('reserved report photo storage', () => {
  beforeEach(() => {
    mocks.configured.mockReturnValue(true);
    mocks.getPublicUrl.mockReset().mockReturnValue({
      data: {
        publicUrl: `https://example.supabase.co/storage/v1/object/public/reports/${reservedPath}`,
      },
    });
    mocks.remove.mockReset().mockResolvedValue({ data: [], error: null });
    mocks.rpc.mockReset().mockResolvedValue({
      data: [{ object_path: reservedPath, expires_at: '2026-08-01T12:10:00Z' }],
      error: null,
    });
    mocks.upload.mockReset().mockResolvedValue({
      data: { path: reservedPath },
      error: null,
    });
    mocks.from.mockReturnValue({
      getPublicUrl: mocks.getPublicUrl,
      remove: mocks.remove,
      upload: mocks.upload,
    });
  });

  it('reserves an opaque exact path before uploading with the matching raster MIME', async () => {
    const file = new File(['photo'], 'street photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file)).resolves.toEqual({
      path: reservedPath,
    });

    expect(mocks.rpc).toHaveBeenCalledWith('reserve_report_photo', {
      p_content_type: 'image/jpeg',
    });
    expect(mocks.from).toHaveBeenCalledWith('reports');
    expect(mocks.upload).toHaveBeenCalledWith(
      reservedPath,
      expect.any(Blob),
      expect.objectContaining({
        upsert: false,
        contentType: 'image/jpeg',
      }),
    );
    expect(String(mocks.upload.mock.calls[0]?.[0])).not.toContain('user-1');
  });

  it('rejects SVG before consuming a reservation', async () => {
    const file = new File(['<svg/>'], 'unsafe.svg', {
      type: 'image/svg+xml',
    });

    await expect(uploadReportPhoto(file)).rejects.toMatchObject({
      code: 'PROCESSING',
      message: expect.stringMatching(/JPEG, PNG, WebP, HEIC veya HEIF/i),
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it('maps a rejected daily reservation to a friendly quota error', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'DAILY_PHOTO_LIMIT' },
    });

    await expect(
      uploadReportPhoto(
        new File(['photo'], 'street.jpg', { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({
      code: 'STORAGE_QUOTA',
      message: expect.stringMatching(/günlük fotoğraf/i),
    });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it.each([
    ['reservation auth', 'rpc', { status: 401, message: 'Unauthorized' }],
    ['upload auth', 'upload', { statusCode: 403, message: 'Forbidden' }],
    ['expired JWT', 'upload', { code: 'PGRST301', message: 'JWT expired' }],
  ])('maps %s to an authentication error', async (_label, stage, error) => {
    if (stage === 'rpc') {
      mocks.rpc.mockResolvedValue({ data: null, error });
    } else {
      mocks.upload.mockResolvedValue({ data: null, error });
    }

    await expect(
      uploadReportPhoto(
        new File(['photo'], 'street.jpg', { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
  });

  it('rejects malformed reservation responses without uploading', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ object_path: '../user-1/photo.jpg' }], error: null });

    await expect(
      uploadReportPhoto(
        new File(['photo'], 'street.jpg', { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({ code: 'NETWORK' });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it('attempts owner cleanup when an upload response fails after reservation', async () => {
    mocks.upload.mockResolvedValue({
      data: null,
      error: { status: 500, message: 'storage write failed' },
    });

    await expect(
      uploadReportPhoto(
        new File(['photo'], 'street.jpg', { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({ code: 'NETWORK' });

    expect(mocks.remove).toHaveBeenCalledWith([reservedPath]);
  });

  it('attempts owner cleanup when upload rejects with a transport failure', async () => {
    mocks.upload.mockRejectedValue(new Error('connection reset'));

    await expect(
      uploadReportPhoto(
        new File(['photo'], 'street.jpg', { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({
      code: 'NETWORK',
      message: expect.stringMatching(/yüklenemedi/i),
    });

    expect(mocks.remove).toHaveBeenCalledWith([reservedPath]);
  });

  it('removes only the exact reserved path through the owner-authorized Storage API', async () => {
    await expect(removeReportPhoto(reservedPath)).resolves.toBeUndefined();

    expect(mocks.remove).toHaveBeenCalledWith([reservedPath]);
  });

  it('derives the public URL from an opaque associated path', () => {
    expect(getReportPhotoPublicUrl(reservedPath)).toBe(
      `https://example.supabase.co/storage/v1/object/public/reports/${reservedPath}`,
    );
    expect(mocks.getPublicUrl).toHaveBeenCalledWith(reservedPath);
  });

  it('rejects uploads when the Supabase service is unconfigured', async () => {
    mocks.configured.mockReturnValue(false);

    await expect(
      uploadReportPhoto(
        new File(['photo'], 'street.jpg', { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({ code: 'NETWORK' });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
