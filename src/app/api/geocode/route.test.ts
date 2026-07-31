import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/geocode/route';

describe('geocode route', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('rejects empty and oversized queries in Turkish', async () => {
    const empty = await GET(
      new NextRequest('http://localhost/api/geocode?query=%20%20'),
    );
    const oversized = await GET(
      new NextRequest(
        `http://localhost/api/geocode?query=${encodeURIComponent('a'.repeat(121))}`,
      ),
    );

    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ error: 'Geçersiz arama metni.' });
    expect(oversized.status).toBe(400);
  });

  it('returns a Turkish gateway error when Mapbox fails', async () => {
    vi.stubEnv('MAPBOX_ACCESS_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bad', { status: 503 })));

    const response = await GET(
      new NextRequest('http://localhost/api/geocode?query=Antakya'),
    );

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: 'Adres servisine ulaşılamadı.',
    });
  });
});
