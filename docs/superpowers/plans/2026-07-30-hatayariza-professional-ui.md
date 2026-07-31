# HatayArıza Professional UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn HatayArıza into a professional, Turkish, mobile-first civic incident map where a citizen can select a location and submit a report in two short stages.

**Architecture:** Keep the existing Next.js App Router, Supabase, Mapbox, and local demo data layers. Split the current 563-line `IncidentMap` into focused map, header, filter, preview, composer, and status components; keep orchestration in `IncidentMap` and put pure transformations/storage guards in testable `src/lib` helpers. Replace anonymous table-wide updates with an atomic Supabase confirmation RPC.

**Tech Stack:** Next.js 15.3.3, React 19.1, TypeScript 5.7, Tailwind CSS 3.4, Mapbox GL JS 3.16, Supabase JS 2.x, Radix Dialog, Lucide React, Vitest, Testing Library.

## Global Constraints

- Primary surface: responsive web application; visual reference viewport is exactly `390 × 844`.
- Primary user: a citizen in Hatay reporting an infrastructure problem quickly.
- Primary action copy: `Arıza Bildir`.
- Report flow: location selection, then incident details.
- UI language and document language: Turkish (`tr`).
- Preserve search, filtering, geolocation on explicit request, photo upload, confirmation, realtime updates, Mapbox mode, and local demo mode.
- Do not add authentication, a municipal admin dashboard, comments, messaging, ratings, new report categories, or new routes.
- Use the selected visual target at `docs/superpowers/specs/assets/hatayariza-hizli-konum.png`.
- Use Lucide icons; do not use emoji, handcrafted SVG, decorative illustration, glassmorphism, gradients, neon, or nested card stacks.
- Keep touch targets at least `44 × 44` CSS pixels.
- Do not disable browser zoom.
- No hidden asynchronous failures: loading, empty, success, validation, denial, limit, and network states need visible Turkish feedback.
- The workspace currently has no `.git` directory. Each task includes the intended commit command, but execution must skip it unless a Git repository exists by that checkpoint.

---

## Planned File Structure

### Create

- `eslint.config.mjs` — non-interactive Next.js flat ESLint configuration.
- `vitest.config.ts` — jsdom-based unit/component test configuration.
- `src/test/setup.ts` — Testing Library matchers and cleanup.
- `src/test/setup.test.ts` — quality-gate smoke test.
- `src/app/layout.test.ts` — Turkish metadata regression test.
- `src/lib/incident-metadata.ts` — Turkish incident labels, colors, and filter order.
- `src/lib/report-view.ts` — GeoJSON conversion, filtering, sorting, relative-time formatting.
- `src/lib/safe-storage.ts` — guarded JSON localStorage reads and writes.
- `src/lib/report-view.test.ts` — pure map/report view tests.
- `src/lib/safe-storage.test.ts` — malformed storage regression tests.
- `src/lib/reports.test.ts` — local confirmation success, duplicate, and daily-limit tests.
- `src/components/incident-map/map-header.tsx` — brand, search, and demo notice.
- `src/components/incident-map/incident-filters.tsx` — Turkish category filters.
- `src/components/incident-map/map-controls.tsx` — one explicit geolocation control.
- `src/components/incident-map/map-canvas.tsx` — Mapbox/demo rendering and click event bridge.
- `src/components/incident-map/report-preview-sheet.tsx` — selected/nearby report summary and primary CTA.
- `src/components/incident-map/report-composer.tsx` — accessible Radix report dialog and form.
- `src/components/incident-map/status-notice.tsx` — aria-live feedback.
- `src/components/incident-map/chrome.test.tsx` — map chrome component tests.
- `src/components/incident-map/report-composer.test.tsx` — dialog and validation tests.
- `src/components/incident-map/map-canvas.test.tsx` — Mapbox event bridge regression tests.
- `src/components/incident-map/incident-map.test.tsx` — integrated citizen flow component tests.

### Modify

- `package.json` and `package-lock.json` — lint/test scripts and test dependencies.
- `tailwind.config.ts` — named civic palette, radii, and shadow tokens.
- `src/app/globals.css` — light civic base styles, focus ring, safe-area handling.
- `src/app/layout.tsx` — Turkish metadata, language, theme color, zoom accessibility.
- `src/app/page.tsx` — light application shell.
- `src/app/manifest.webmanifest` — Turkish PWA metadata and new theme colors.
- `src/components/incident-map.tsx` — focused orchestration using the new components.
- `src/lib/reports.ts` — typed confirmation errors, safe local confirmation, RPC usage.
- `src/lib/storage.ts` — persistent local demo image data and image resource cleanup.
- `src/app/api/geocode/route.ts` — bounded input and upstream error handling.
- `supabase-migration.sql` — remove public updates and add atomic confirmation storage/RPC.
- `README.md` — Turkish product behavior, commands, and migration notes.

---

### Task 1: Establish Non-Interactive Quality Gates

**Files:**

- Create: `eslint.config.mjs`
- Create: `vitest.config.ts`
- Create: `src/test/setup.ts`
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**

- Produces: `npm run lint`, `npm run test`, and `npm run test:watch`.
- Produces: jsdom with `@testing-library/jest-dom/vitest` loaded before every test.

- [ ] **Step 1: Add a failing smoke test for the test environment**

Create `src/test/setup.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

describe('test environment', () => {
  it('provides a browser-like document', () => {
    const node = document.createElement('div');
    node.textContent = 'HatayArıza';
    document.body.append(node);
    expect(node).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the smoke test and verify the missing runner failure**

Run:

```powershell
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- --run
```

Expected: FAIL because `test`/Vitest is not configured.

- [ ] **Step 3: Install only the required test dependencies**

Run:

```powershell
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" install --save-dev vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @eslint/eslintrc
```

- [ ] **Step 4: Add exact scripts and Vitest configuration**

Update `package.json` scripts:

```json
{
  "lint": "eslint .",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
    clearMocks: true,
  },
});
```

Create `src/test/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());
```

Create `eslint.config.mjs`:

```js
import { FlatCompat } from '@eslint/eslintrc';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory: here });

const config = [
  {
    ignores: ['.next/**', 'node_modules/**', 'coverage/**'],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
];

export default config;
```

- [ ] **Step 5: Patch the production framework vulnerability**

Upgrade to the current stable Next.js and React line because the backport line still resolves vulnerable PostCSS and Sharp builds:

```powershell
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" install next@16.2.12 react@19.2.0 react-dom@19.2.0 eslint-config-next@16.2.12 @types/react@latest @types/react-dom@latest
```

Migrate `eslint.config.mjs` to Next.js 16's native flat configuration and ignore generated `next-env.d.ts`.

Pin Next.js's transitive `postcss` and optional `sharp` packages to the first patched versions reported by the registry audit, then verify the production build before accepting the overrides.

- [ ] **Step 6: Run all quality commands**

Run:

```powershell
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run lint
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run build
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" audit --omit=dev
```

Expected: smoke test PASS; lint and build exit `0`; production audit reports no known vulnerabilities.

- [ ] **Step 7: Checkpoint**

If Git exists:

```powershell
git add package.json package-lock.json eslint.config.mjs vitest.config.ts src/test
git commit -m "test: add non-interactive frontend quality gates"
```

Otherwise record: `Checkpoint 1 complete; Git unavailable in workspace.`

---

### Task 2: Extract Pure Report View and Safe Storage Logic

**Files:**

- Create: `src/lib/incident-metadata.ts`
- Create: `src/lib/report-view.ts`
- Create: `src/lib/report-view.test.ts`
- Create: `src/lib/safe-storage.ts`
- Create: `src/lib/safe-storage.test.ts`
- Modify: `src/types/report.ts`

**Interfaces:**

- Produces: `INCIDENT_META`, `INCIDENT_FILTERS`, `getIncidentLabel(type)`.
- Produces: `filterReports(reports, filter)`, `sortReports(reports, sort)`, `toReportFeatureCollection(reports)`, `formatRelativeTime(iso, now?)`.
- Produces: `readStorageJson<T>(storage, key, fallback, validate?)` and `writeStorageJson(storage, key, value)`.

- [ ] **Step 1: Write failing tests for Turkish metadata and report filtering**

Create tests that assert:

```ts
expect(getIncidentLabel('Water')).toBe('Su');
expect(INCIDENT_FILTERS.map((item) => item.value)).toEqual([
  'All', 'Water', 'Electricity', 'Road', 'Internet', 'Sewer', 'Other',
]);
expect(filterReports(seedReports, 'Road').map((item) => item.id)).toEqual(['road']);
```

- [ ] **Step 2: Write failing tests for GeoJSON and relative time**

Assert that a Water report becomes a GeoJSON `Feature` with:

```ts
{
  geometry: { type: 'Point', coordinates: [36.2027, 36.2067] },
  properties: {
    id: 'water',
    incidentType: 'Water',
    color: '#147d92',
    confirmationCount: 3,
  },
}
```

Assert `formatRelativeTime(fiveMinutesAgo, now)` returns `5 dk önce`.

- [ ] **Step 3: Write failing malformed-storage tests**

```ts
localStorage.setItem('broken', '{not-json');
expect(readStorageJson(localStorage, 'broken', [])).toEqual([]);
expect(() => writeStorageJson(localStorage, 'value', { ok: true })).not.toThrow();
```

- [ ] **Step 4: Run focused tests and verify failures**

Run:

```powershell
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test -- src/lib/report-view.test.ts src/lib/safe-storage.test.ts
```

Expected: FAIL because the modules do not exist.

- [ ] **Step 5: Implement metadata and pure helpers**

Use these public types:

```ts
export type IncidentFilter = 'All' | IncidentType;
export type ReportSort = 'newest' | 'oldest' | 'confirmed';
```

`toReportFeatureCollection` must return one FeatureCollection and must not import React or Mapbox.

`readStorageJson` must catch parsing/access errors and return the supplied fallback without mutating it.

- [ ] **Step 6: Run focused and full tests**

Expected: all new tests PASS.

- [ ] **Step 7: Checkpoint**

If Git exists, commit as:

```powershell
git add src/lib/incident-metadata.ts src/lib/report-view.ts src/lib/report-view.test.ts src/lib/safe-storage.ts src/lib/safe-storage.test.ts src/types/report.ts
git commit -m "refactor: extract report view and storage helpers"
```

---

### Task 3: Make Confirmation Atomic and Restrict Anonymous Updates

**Files:**

- Modify: `supabase-migration.sql`
- Modify: `src/lib/reports.ts`
- Create: `src/lib/reports.test.ts`

**Interfaces:**

- Produces: `ReportActionError` with codes `ALREADY_CONFIRMED`, `DAILY_LIMIT`, `NOT_FOUND`, `NETWORK`.
- Changes: `confirmReport(reportId: string, deviceId: string): Promise<Report>`.
- Produces database RPC: `public.confirm_report(p_report_id uuid, p_device_token text)`.

- [ ] **Step 1: Write failing local confirmation tests**

In jsdom/local mode:

```ts
const updated = await confirmReport('demo-water-1', '11111111-1111-4111-8111-111111111111');
expect(updated.confirmation_count).toBe(4);

await expect(
  confirmReport('demo-water-1', '11111111-1111-4111-8111-111111111111'),
).rejects.toMatchObject({ code: 'ALREADY_CONFIRMED' });
```

Seed 50 confirmations for the same day and assert the next request rejects with `DAILY_LIMIT`.

- [ ] **Step 2: Run the test and verify signature/behavior failures**

Expected: FAIL because current `confirmReport` accepts only one argument and has no typed errors.

- [ ] **Step 3: Implement safe local confirmation**

Move confirmation storage keys and daily-limit logic from the component into `reports.ts`. Read both keys through `readStorageJson`. Persist the device confirmation only after the report update succeeds.

- [ ] **Step 4: Replace the SQL update policy with an RPC**

`supabase-migration.sql` must:

1. Drop policy `"Allow public updates"`.
2. Create `public.report_confirmations` with a foreign key to `reports`, a constrained UUID-shaped `device_token`, `created_at`, and unique `(report_id, device_token)`.
3. Enable RLS without anonymous table policies.
4. Create `public.confirm_report` as `SECURITY DEFINER SET search_path = public`.
5. Acquire `pg_advisory_xact_lock(hashtext(p_device_token || current_date::text))`.
6. Reject a token with 50 confirmations on the current UTC date.
7. Insert the confirmation and update `confirmation_count = confirmation_count + 1` in one transaction.
8. Revoke default function access and grant execute only to `anon` and `authenticated`.

Use this function shape:

```sql
drop policy if exists "Allow public updates" on public.reports;

create table if not exists public.report_confirmations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  device_token text not null check (
    device_token ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  ),
  created_at timestamptz not null default now(),
  unique (report_id, device_token)
);

alter table public.report_confirmations enable row level security;

create or replace function public.confirm_report(
  p_report_id uuid,
  p_device_token text
)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
  v_today_count integer;
begin
  if p_device_token !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'invalid_device_token' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_device_token || (now() at time zone 'utc')::date::text));

  select count(*)
    into v_today_count
    from public.report_confirmations
   where device_token = p_device_token
     and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';

  if v_today_count >= 50 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;

  insert into public.report_confirmations (report_id, device_token)
  values (p_report_id, p_device_token);

  update public.reports
     set confirmation_count = confirmation_count + 1,
         updated_at = now()
   where id = p_report_id
   returning * into v_report;

  if v_report.id is null then
    raise exception 'report_not_found' using errcode = 'P0002';
  end if;

  return v_report;
end;
$$;

revoke all on function public.confirm_report(uuid, text) from public;
grant execute on function public.confirm_report(uuid, text) to anon, authenticated;
```

- [ ] **Step 5: Update the Supabase client branch**

Use:

```ts
const { data, error } = await supabase
  .rpc('confirm_report', { p_report_id: reportId, p_device_token: deviceId })
  .single();
```

Map known PostgreSQL errors to `ReportActionError`; map all other failures to `NETWORK`.

- [ ] **Step 6: Run report tests and build**

Expected: confirmation tests PASS and TypeScript build exits `0`.

- [ ] **Step 7: Checkpoint**

If Git exists, commit as:

```powershell
git add supabase-migration.sql src/lib/reports.ts src/lib/reports.test.ts
git commit -m "fix: secure and atomically update report confirmations"
```

---

### Task 4: Implement the Civic Visual System and Turkish Application Shell

**Files:**

- Modify: `tailwind.config.ts`
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/manifest.webmanifest`

**Interfaces:**

- Produces palette tokens: `ink`, `paper`, `terracotta`, `teal`, `mist`.
- Produces reusable focus behavior: `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2`.

- [ ] **Step 1: Write a failing shell metadata test**

Create `src/app/layout.test.ts`, import `metadata`, and assert:

```ts
expect(metadata.title).toBe('HatayArıza | Kent Sorunlarını Bildir');
expect(metadata.description).toContain('Hatay');
```

- [ ] **Step 2: Verify the existing English metadata fails**

Expected: FAIL with current `HatayAriza` title/English description.

- [ ] **Step 3: Apply exact shell changes**

- Set `<html lang="tr">`.
- Remove `maximumScale`.
- Set light theme color `#f7f4ee`.
- Use body background `#f7f4ee` and text `#10213b`.
- Update metadata and PWA copy to Turkish.
- Add `env(safe-area-inset-bottom)` support for the bottom action area.
- Add `prefers-reduced-motion` handling.

- [ ] **Step 4: Run metadata test, lint, and build**

Expected: PASS and no accessibility lint errors.

- [ ] **Step 5: Checkpoint**

If Git exists, commit as:

```powershell
git add tailwind.config.ts src/app/globals.css src/app/layout.tsx src/app/page.tsx src/app/manifest.webmanifest
git commit -m "style: add Turkish civic design system"
```

---

### Task 5: Build the Header, Filters, Controls, Status, and Preview Components

**Files:**

- Create: `src/components/incident-map/map-header.tsx`
- Create: `src/components/incident-map/incident-filters.tsx`
- Create: `src/components/incident-map/map-controls.tsx`
- Create: `src/components/incident-map/status-notice.tsx`
- Create: `src/components/incident-map/report-preview-sheet.tsx`
- Create: `src/components/incident-map/chrome.test.tsx`

**Interfaces:**

- `MapHeaderProps`: search value, loading/error state, `onSearchChange`, `onSearchSubmit`, `demoMode`.
- `IncidentFiltersProps`: `value: IncidentFilter`, `onChange(filter)`.
- `MapControlsProps`: `onLocate()`, `isLocating`, `disabled?`.
- `StatusNoticeProps`: `notice: { tone: 'info' | 'success' | 'warning' | 'error'; message: string } | null`.
- `ReportPreviewSheetProps`: `report: Report | null`, `onReport()`, `onConfirm(id)`, `confirmState`.

- [ ] **Step 1: Write failing rendering and interaction tests**

Assert:

- Header contains `HatayArıza`, `Kent sorunlarını birlikte görünür kılalım`, and `Adres veya mahalle ara`.
- Filters use Turkish labels and expose `aria-pressed`.
- There is exactly one button named `Konumumu bul`.
- Preview contains one `Arıza Bildir` button.
- Clicking `Arıza Bildir` calls `onReport` once.
- `StatusNotice` uses `role="status"` for success/info and `role="alert"` for error.

- [ ] **Step 2: Run tests and verify missing components fail**

- [ ] **Step 3: Implement the components from the selected visual target**

Use `Search`, `MapPin`, `LocateFixed`, `Megaphone`, `Clock3`, `UsersRound`, `CheckCircle2`, and incident icons from `lucide-react`.

Keep normal report content on one surface with dividers. Do not add a second toolbar, sort dropdown, duplicate zoom buttons, or draggable panel.

- [ ] **Step 4: Run component tests at 100% pass**

- [ ] **Step 5: Checkpoint**

If Git exists, commit as:

```powershell
git add src/components/incident-map
git commit -m "feat: add citizen-focused map chrome"
```

---

### Task 6: Build an Accessible Two-Stage Report Composer

**Files:**

- Create: `src/components/incident-map/report-composer.tsx`
- Create: `src/components/incident-map/report-composer.test.tsx`
- Modify: `src/lib/storage.ts`

**Interfaces:**

- `ReportDraft`: `{ incidentType: IncidentType; description: string; photoFile: File | null }`.
- `ReportComposerProps`: `open`, `location`, `submitting`, `error`, `onOpenChange`, `onSubmit`.
- `onSubmit(draft: ReportDraft): Promise<void>`.

- [ ] **Step 1: Write failing accessible-dialog tests**

Assert:

```ts
expect(screen.getByRole('dialog', { name: 'Arıza detayları' })).toBeVisible();
expect(screen.getByLabelText('Arıza türü')).toBeVisible();
expect(screen.getByLabelText('Açıklama')).toBeVisible();
expect(screen.getByLabelText('Fotoğraf ekle (isteğe bağlı)')).toBeVisible();
```

Submit an empty description and assert `Sorunu kısaca açıklayın.` is visible and linked with `aria-describedby`.

- [ ] **Step 2: Run tests and verify the component is missing**

- [ ] **Step 3: Implement with Radix Dialog**

Use `Dialog.Root`, `Portal`, `Overlay`, `Content`, `Title`, `Description`, and `Close`. Radix owns focus trapping, Escape handling, and focus restoration.

Render as a bottom sheet on mobile and a centered panel at `md` and above. Preserve form state when `onSubmit` rejects.

- [ ] **Step 4: Make local photo data durable**

Compress images to WebP at max width `1200`, quality `0.78`, then return a data URL in demo mode instead of an object URL. If localStorage quota fails, return a typed upload error and keep the form values.

- [ ] **Step 5: Run dialog tests and build**

Expected: dialog tests PASS, build exits `0`.

- [ ] **Step 6: Checkpoint**

If Git exists, commit as:

```powershell
git add src/components/incident-map/report-composer.tsx src/components/incident-map/report-composer.test.tsx src/lib/storage.ts
git commit -m "feat: add accessible report composer"
```

---

### Task 7: Isolate Mapbox/Demo Rendering and Fix Stale Map Click State

**Files:**

- Create: `src/components/incident-map/map-canvas.tsx`
- Create: `src/components/incident-map/map-canvas.test.tsx`
- Modify: `src/components/incident-map.tsx`

**Interfaces:**

- `MapCanvasProps`: reports, filter, center, selectingLocation, selectedLocation, selectedReportId, `onLocationSelect`, `onReportSelect`, `onMapReady`.
- `MapCanvasHandle`: `flyTo(center, zoom)`.

- [ ] **Step 1: Write a regression test around the event bridge**

Mock Mapbox and assert that a click registered during initial render reads the latest `selectingLocation=true` value after a rerender and calls `onLocationSelect`.

The test must fail against an implementation that closes over the initial prop.

- [ ] **Step 2: Run the test and verify the red state**

- [ ] **Step 3: Implement the map event bridge with refs**

Maintain:

```ts
const selectingRef = useRef(selectingLocation);
const locationSelectRef = useRef(onLocationSelect);

useEffect(() => {
  selectingRef.current = selectingLocation;
  locationSelectRef.current = onLocationSelect;
}, [selectingLocation, onLocationSelect]);
```

The Mapbox `click` callback must read from the refs. Add a layer-specific report click handler and cluster zoom handler. Clean up markers, controls, handlers, and the map on unmount.

- [ ] **Step 4: Remove duplicate demo controls**

Demo mode renders the iframe/map surface and one location control supplied by `MapControls`; it must not render its own second zoom stack. Keep demo zoom accessible only if it is unique and named `Yakınlaştır`/`Uzaklaştır`.

- [ ] **Step 5: Run map tests, lint, and build**

- [ ] **Step 6: Checkpoint**

If Git exists, commit as:

```powershell
git add src/components/incident-map/map-canvas.tsx src/components/incident-map/map-canvas.test.tsx src/components/incident-map.tsx
git commit -m "fix: keep map interactions synchronized with report state"
```

---

### Task 8: Integrate the Complete Citizen Reporting Flow

**Files:**

- Modify: `src/components/incident-map.tsx`
- Create: `src/components/incident-map/incident-map.test.tsx`
- Modify: `src/app/api/geocode/route.ts`

**Interfaces:**

- IncidentMap owns reports, filters, selected report/location, report mode, search state, submit state, confirmation state, and notices.
- Child components communicate only through typed props from Tasks 5–7.

- [ ] **Step 1: Write failing integration tests**

Cover:

1. Initial render shows Turkish header and exactly one primary `Arıza Bildir`.
2. Clicking `Arıza Bildir` shows `Haritada arızanın olduğu noktaya dokunun.`
3. Map callback opens `Arıza detayları`.
4. Successful submit closes the dialog and announces `Bildiriminiz alındı.`
5. Submit failure keeps the dialog values and announces `Bildirim gönderilemedi. Lütfen tekrar deneyin.`
6. Confirmation duplicate maps to `Bu bildirimi daha önce doğruladınız.`
7. Geolocation is not called on mount and is called only after `Konumumu bul`.

- [ ] **Step 2: Run the integration test and verify failures**

- [ ] **Step 3: Replace the monolithic render with composed components**

Remove panel dragging, sort UI, duplicate zoom UI, Photo URL input, English strings, and automatic geolocation.

Keep Supabase realtime subscriptions and update the selected report when realtime payloads arrive.

- [ ] **Step 4: Harden geocoding**

The API must:

- Trim query input.
- Reject empty or more than `120` characters with status `400`.
- Use `fetch(..., { signal: AbortSignal.timeout(8000) })`.
- Return a Turkish `502` error payload when Mapbox fails.

The client must display `Adres aranamadı. Lütfen tekrar deneyin.` and preserve the query.

- [ ] **Step 5: Run integration tests, full tests, lint, and build**

Expected: all exit `0`.

- [ ] **Step 6: Checkpoint**

If Git exists, commit as:

```powershell
git add src/components/incident-map.tsx src/components/incident-map/incident-map.test.tsx src/app/api/geocode/route.ts
git commit -m "feat: integrate fast citizen incident reporting flow"
```

---

### Task 9: Documentation, Visual QA, and Final Verification

**Files:**

- Modify: `README.md`
- Verify: all files above
- Evidence output: outside the repository under the current Codex visualization directory

**Interfaces:**

- Produces documented setup for the new `report_confirmations` table/RPC.
- Produces desktop/mobile/interaction screenshots and a mismatch ledger against the selected reference.

- [ ] **Step 1: Update README**

Document:

- Turkish product goal and two-stage flow.
- `npm run dev`, `npm run test`, `npm run lint`, `npm run build`.
- Required environment variables.
- Requirement to apply the complete `supabase-migration.sql`.
- Anonymous-device confirmation limitation.

- [ ] **Step 2: Run the fresh final command set**

```powershell
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run test
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run lint
npm --prefix "C:\Users\AhmetBolat\Projects\HatayAriza" run build
```

Expected: zero failed tests, lint exit `0`, build exit `0`.

- [ ] **Step 3: Run Browser checks**

The flow under test is:

`app loads → Arıza Bildir → map location selection → report dialog → validation → successful local submission → new report preview`

Verify:

- URL/title identity
- meaningful non-blank DOM
- no Next/Vite/Webpack overlay
- no relevant console error/warning
- `1280 × 720` desktop screenshot
- `390 × 844` mobile screenshot
- category filter interaction
- explicit geolocation denial fallback
- dialog focus, Escape close, and focus return
- successful confirmation and duplicate confirmation feedback

- [ ] **Step 4: Compare rendered output with the selected reference**

Create one combined comparison containing:

- `docs/superpowers/specs/assets/hatayariza-hizli-konum.png`
- fresh `390 × 844` implementation screenshot

Record and resolve visible mismatches in hierarchy, spacing, typography, color, control duplication, clipping, horizontal overflow, and CTA prominence. Intentional deviation: the generated reference's static date control is omitted because it is not part of the product requirements.

- [ ] **Step 5: Re-run the full verification after visual fixes**

Do not reuse earlier results. Run tests, lint, build, console check, and mobile interaction again.

- [ ] **Step 6: Final checkpoint**

If Git exists:

```powershell
git add README.md
git commit -m "docs: document professional citizen reporting experience"
```

Otherwise record: `Implementation complete with nine checkpoints; Git unavailable in workspace.`
