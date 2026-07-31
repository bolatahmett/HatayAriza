# HatayAriza

HatayAriza is a mobile-first community incident map for reporting infrastructure issues in Hatay. Citizens can drop reports on an interactive map, confirm problems, and see updates in real time.

## Features

- Interactive map centered on Hatay
- Browser geolocation and current position marker
- Report creation with incident type, description, and optional photo
- Marker colors by incident type
- Confirmation flow with anonymous device-based protection
- Basic rate limiting and validation
- Realtime updates via Supabase
- PWA metadata and installable shell

## Tech Stack

- Next.js 16 App Router
- TypeScript
- TailwindCSS
- Google Maps JavaScript API with Advanced Markers
- Supabase

## Environment Variables

Create a .env.local file with:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
NEXT_PUBLIC_GOOGLE_MAP_ID=your-google-map-id
```

Enable both Maps JavaScript API and Geocoding API for the Google Cloud project.
Restrict the API key to the production and localhost website origins and
restrict its API scope to those two APIs. Create a JavaScript vector Map ID for
Advanced Markers. Address search uses the browser-side Google Geocoding service
and is biased to the currently visible Hatay map area.

## Supabase Setup

1. Create a Supabase project.
2. Create a table named reports with the following columns:
   - id uuid primary key default gen_random_uuid()
   - latitude double precision not null
   - longitude double precision not null
   - incident_type text not null
   - description text not null
   - photo_url text
   - status text default 'OPEN'
   - confirmation_count integer default 0
   - created_at timestamptz default now()
   - updated_at timestamptz default now()
   - device_id text not null
3. Enable Row Level Security and allow anonymous inserts/selects.

## Local Development

```bash
npm install
npm run dev
```

## Deployment on Vercel

1. Push the project to GitHub.
2. Import the repository in Vercel.
3. Add the environment variables above. Include the Vercel domain in the
   Google API key website restrictions.
4. Deploy.
