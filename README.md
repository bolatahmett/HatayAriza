# HatayAriza

HatayAriza is a mobile-first community incident map for reporting infrastructure issues in Hatay. Citizens can drop reports on an interactive map, confirm problems, and see updates in real time.

## Features

- Interactive map centered on Hatay
- Browser geolocation and current position marker
- Report creation with incident type, description, and optional photo
- Marker colors by incident type
- Google/Apple authenticated reporting and confirmation
- Account-based rate limiting, ownership, and validation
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

### Supabase Auth

1. Create a Supabase project and run `supabase-migration.sql` in the Supabase
   SQL Editor.
2. In **Authentication > URL Configuration**, set **Site URL** to the
   production origin. For example, use `https://hatayariza.example` only as a
   placeholder and replace it with the real production origin.
3. Add both `http://localhost:3000/auth/callback` and
   `https://hatayariza.example/auth/callback` to **Redirect URLs**. Replace
   `https://hatayariza.example` with the real production origin before
   deployment.
4. Enable Google and Apple under **Authentication > Sign In / Providers**.

The application stores the authenticated e-mail address only in Supabase Auth.
It is not copied to public reports, marker data, or public queries. Authorized
moderation can correlate an account with its reports through the Supabase
Dashboard; this project does not include an application admin panel. Apple
private relay addresses are accepted as the user's account e-mail.

### Google

In Google Cloud, create a **Web application** OAuth client. Add the Supabase
provider callback URL shown in the Google provider settings (normally the
project's `/auth/v1/callback` URL) to Google's **Authorized redirect URIs**.
Add `http://localhost:3000` and the real production origin (the replaceable
example is `https://hatayariza.example`) to **Authorized JavaScript origins**
when required by the client configuration.

Enter the Google Client ID and Client Secret only in the Supabase Google
provider settings. They are server-side provider credentials and must not be
placed in `.env.local`, source code, or a `NEXT_PUBLIC_` variable.

### Apple

In Apple Developer, create an App ID with **Sign in with Apple**, a linked
**Services ID** for the website, and a Sign in with Apple key. In the Services
ID website configuration, set the domain to the hostname of the exact provider
callback shown in Supabase, normally `<project-ref>.supabase.co`, and set the
Return URL to the exact callback shown there, normally
`https://<project-ref>.supabase.co/auth/v1/callback`. If the Supabase project
uses a custom domain, use that custom callback hostname and its exact callback
URL instead. Use the Services ID as the web OAuth client identifier.

Generate the Apple client secret from the Services ID, Team ID, Key ID, and
private key, then configure the Services ID and generated client secret only in
Supabase. Keep the private key and client secret out of Next.js environment
variables and source control. Apple web OAuth client secrets expire after at
most six months, so schedule rotation before expiry and update the Supabase
Apple provider settings each time.

Apple returns to the provider callback configured above. Supabase then returns
to an application callback from its **Redirect URLs** allow-list. That
application callback is `http://localhost:3000/auth/callback` locally. For
production, `https://hatayariza.example/auth/callback` is only a replaceable
example of the application callback allow-listed in Supabase; it is not the
Apple provider Return URL.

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
