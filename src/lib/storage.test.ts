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
  });

  it('uploads a compressed photo beneath the authenticated user folder', async () => {
    mocks.upload.mockResolvedValue({ data: { path: 'stored' }, error: null });
    mocks.getPublicUrl.mockReturnValue({
      data: { publicUrl: 'https://example.test/report-photo.jpg' },
    });
    const file = new File(['photo'], 'street photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file, 'user-1')).resolves.toBe(
      'https://example.test/report-photo.jpg',
    );

    expect(mocks.from).toHaveBeenCalledWith('reports');
    expect(mocks.upload).toHaveBeenCalledWith(
      'user-1/1700000000000-street-photo.jpg',
      expect.any(Blob),
      expect.objectContaining({
        upsert: false,
        contentType: 'image/jpeg',
      }),
    );
    expect(mocks.getPublicUrl).toHaveBeenCalledWith(
      'user-1/1700000000000-street-photo.jpg',
    );
  });

  it('maps a rejected storage session to an authentication error', async () => {
    mocks.upload.mockResolvedValue({
      data: null,
      error: { statusCode: 401, message: 'Unauthorized' },
    });
    const file = new File(['photo'], 'street-photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file, 'user-1')).rejects.toMatchObject({
      code: 'AUTH_REQUIRED',
    });
  });

  it('rejects uploads when the Supabase service is unconfigured', async () => {
    mocks.configured.mockReturnValue(false);
    const file = new File(['photo'], 'street-photo.jpg', {
      type: 'image/jpeg',
    });

    await expect(uploadReportPhoto(file, 'user-1')).rejects.toMatchObject({
      code: 'NETWORK',
    });
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
