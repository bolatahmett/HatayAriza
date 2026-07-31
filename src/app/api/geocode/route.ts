import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get('query')?.trim() ?? '';
  if (!query || query.length > 120) {
    return NextResponse.json(
      { error: 'Geçersiz arama metni.' },
      { status: 400 },
    );
  }

  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) {
    const normalizedQuery = query.toLocaleLowerCase('tr-TR');
    const sampleFeatures = [
      { place_name: 'Antakya Merkez, Hatay', center: [36.2027, 36.2067] },
      { place_name: 'Defne, Hatay', center: [36.165, 36.216] },
      { place_name: 'Samandağ, Hatay', center: [35.973, 36.078] },
    ].filter((feature) =>
      feature.place_name.toLocaleLowerCase('tr-TR').includes(normalizedQuery),
    );
    return NextResponse.json({
      features: sampleFeatures,
    });
  }

  try {
    const response = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${token}&country=tr&language=tr&limit=5`,
      { signal: AbortSignal.timeout(8_000) },
    );
    if (!response.ok) throw new Error(`Mapbox returned ${response.status}`);
    const payload = await response.json();
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      { error: 'Adres servisine ulaşılamadı.' },
      { status: 502 },
    );
  }
}
