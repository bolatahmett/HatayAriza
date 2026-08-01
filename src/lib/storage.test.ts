import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  configured: vi.fn(() => true),
  from: vi.fn(),
  upload: vi.fn(),
  getPublicUrl: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: mocks.configured,
  supabase: {
    storage: {
      from: mocks.from,
    },
  },
}));

import { uploadReportPhoto } from '@/lib/storage';

describe('account-owned report photo uploads', () => {
  beforeEach(() => {
    mocks.configured.mockReturnValue(true);
    mocks.upload.mockReset();
    mocks.getPublicUrl.mockReset();
    mocks.from.mockReturnValue({
      upload: mocks.upload,
      getPublicUrl: mocks.getPublicUrl,
    });
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
      '12345678-1234-4234-8234-123456789abc',
    );
  });

  it('uploads a photo with an opaque object key that reveals no account id', async () => {
    mocks.upload.mockResolvedValue({ data: { path: 'stored' }, error: null });
    mocks.getPublicUrl.mockReturnValue({
      data: { publicUrl: 'https://example.test/report-photo.jpg' },
    });
    const file = new File(['photo'], 'street photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file)).resolves.toBe(
      'https://example.test/report-photo.jpg',
    );

    expect(mocks.from).toHaveBeenCalledWith('reports');
    expect(mocks.upload).toHaveBeenCalledWith(
      '1700000000000-12345678-1234-4234-8234-123456789abc-street-photo.jpg',
      expect.any(Blob),
      expect.objectContaining({
        upsert: false,
        contentType: 'image/jpeg',
      }),
    );
    expect(mocks.getPublicUrl).toHaveBeenCalledWith(
      '1700000000000-12345678-1234-4234-8234-123456789abc-street-photo.jpg',
    );
    expect(String(mocks.upload.mock.calls[0]?.[0])).not.toContain('user-1');
  });

  it.each([
    ['statusCode 401', { statusCode: 401, message: 'Unauthorized' }],
    ['status 403', { status: '403', message: 'Forbidden' }],
    ['expired JWT code', { code: 'PGRST301', message: 'JWT expired' }],
  ])('maps %s to an authentication error', async (_label, error) => {
    mocks.upload.mockResolvedValue({
      data: null,
      error,
    });
    const file = new File(['photo'], 'street-photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file)).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
  });

  it('rejects uploads when the Supabase service is unconfigured', async () => {
    mocks.configured.mockReturnValue(false);
    const file = new File(['photo'], 'street-photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file)).rejects.toMatchObject({
      code: 'NETWORK',
    });
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
