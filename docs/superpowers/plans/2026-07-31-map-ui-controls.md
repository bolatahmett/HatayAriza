# Map UI Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make search, incident details, and notices dismissible while adding type-specific Google Maps marker icons and one-click incident focusing without weakening the primary citizen reporting action.

**Architecture:** `IncidentMap` remains the state and event orchestrator. Presentational components become controlled through explicit `expanded`/`onExpandedChange` and dismissal/focus callbacks, while `MapCanvas` continues to own Google Maps-specific DOM and navigation. Incident label, color, and Lucide icon selection live in one typed metadata source shared by map markers and the detail sheet.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5.7, Tailwind CSS 3.4, Google Maps JavaScript API Advanced Markers, Lucide React, Vitest 4, Testing Library.

## Global Constraints

- Mobile reference viewport is exactly `390×844`; desktop verification viewport is exactly `1280×720`.
- Mobile starts with search and incident detail collapsed; desktop starts with search expanded and incident detail collapsed.
- Mobile search-result selection collapses search; desktop selection keeps search expanded.
- **Arıza Bildir** must remain visible and usable while incident detail is collapsed.
- Water → `Droplets`, Electricity → `Zap`, Road → `Construction`, Internet → `Wifi`, Sewer → `Waves`, Other → `TriangleAlert`.
- Selected markers are approximately 15% larger and gain a white ring plus stronger shadow.
- All new user-facing copy and accessible names are Turkish; icon buttons have at least a `44×44` pixel target.
- `aria-expanded`, `aria-controls`, visible keyboard focus, and reduced-motion behavior are required.
- Do not add a new dependency, route, map provider, modal, drawer, account flow, or incident category.

---

## File Structure

- Create `src/lib/incident-metadata.test.ts`: exhaustive icon mapping and unknown-runtime-type fallback tests.
- Modify `src/lib/incident-metadata.ts`: typed label/color/icon metadata and safe lookup helpers.
- Modify `src/components/incident-map/map-canvas.tsx`: render Lucide glyphs in Google `PinElement`s and clean up their React roots.
- Modify `src/components/incident-map/map-canvas.test.tsx`: marker glyph, selected-state, and existing marker-click coverage.
- Modify `src/app/globals.css`: marker glyph sizing plus selected ring/scale/shadow.
- Modify `src/components/incident-map/map-header.tsx`: controlled compact/open search UI and focus return.
- Modify `src/components/incident-map/report-preview-sheet.tsx`: controlled summary/detail UI, shared incident icon, and map-focus action.
- Modify `src/components/incident-map/status-notice.tsx`: dismiss control.
- Modify `src/components/incident-map/chrome.test.tsx`: isolated behavior and accessibility tests for the three controlled components.
- Modify `src/components/incident-map.tsx`: responsive defaults, preference preservation, marker/detail coordination, notice dismissal, and focus callbacks.
- Modify `src/components/incident-map/incident-map.test.tsx`: orchestration, responsive behavior, focus coordinates, and notice lifecycle tests.

---

### Task 1: Typed Incident Icon Metadata

**Files:**
- Create: `src/lib/incident-metadata.test.ts`
- Modify: `src/lib/incident-metadata.ts:1-40`

**Interfaces:**
- Consumes: `IncidentType` from `src/types/report.ts`.
- Produces: `IncidentMetadata`, `getIncidentMetadata(type: string): IncidentMetadata`, and `getIncidentIcon(type: string): LucideIcon`; existing `getIncidentLabel` and `getIncidentColor` remain available and become runtime-safe.

- [ ] **Step 1: Write the failing metadata tests**

Create `src/lib/incident-metadata.test.ts`:

```ts
import {
  Construction,
  Droplets,
  TriangleAlert,
  Waves,
  Wifi,
  Zap,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';
import {
  INCIDENT_META,
  getIncidentMetadata,
} from '@/lib/incident-metadata';

describe('incident metadata', () => {
  it('maps every incident type to its approved icon', () => {
    expect(INCIDENT_META.Water.icon).toBe(Droplets);
    expect(INCIDENT_META.Electricity.icon).toBe(Zap);
    expect(INCIDENT_META.Road.icon).toBe(Construction);
    expect(INCIDENT_META.Internet.icon).toBe(Wifi);
    expect(INCIDENT_META.Sewer.icon).toBe(Waves);
    expect(INCIDENT_META.Other.icon).toBe(TriangleAlert);
  });

  it('falls back to Other for an unknown runtime value', () => {
    expect(getIncidentMetadata('Unknown')).toBe(INCIDENT_META.Other);
  });
});
```

- [ ] **Step 2: Run the focused test and verify the red state**

Run: `npm test -- src/lib/incident-metadata.test.ts`

Expected: FAIL because metadata does not yet expose `icon` or `getIncidentMetadata`.

- [ ] **Step 3: Implement the typed metadata and safe helpers**

Replace the metadata definition and helper section in `src/lib/incident-metadata.ts` with:

```ts
import {
  Construction,
  Droplets,
  TriangleAlert,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { IncidentFilter, IncidentType } from '@/types/report';

export type IncidentMetadata = {
  label: string;
  color: string;
  icon: LucideIcon;
};

export const INCIDENT_META: Record<IncidentType, IncidentMetadata> = {
  Water: { label: 'Su', color: '#147d92', icon: Droplets },
  Electricity: { label: 'Elektrik', color: '#d89516', icon: Zap },
  Road: { label: 'Yol', color: '#c95532', icon: Construction },
  Internet: { label: 'İnternet', color: '#6654a3', icon: Wifi },
  Sewer: { label: 'Kanalizasyon', color: '#8a6645', icon: Waves },
  Other: { label: 'Diğer', color: '#68717d', icon: TriangleAlert },
};

export function getIncidentMetadata(type: string): IncidentMetadata {
  return INCIDENT_META[type as IncidentType] ?? INCIDENT_META.Other;
}

export function getIncidentLabel(type: string) {
  return getIncidentMetadata(type).label;
}

export function getIncidentColor(type: string) {
  return getIncidentMetadata(type).color;
}

export function getIncidentIcon(type: string) {
  return getIncidentMetadata(type).icon;
}
```

Keep `INCIDENT_FILTERS` between `INCIDENT_META` and the helper functions so its existing public shape does not change.

- [ ] **Step 4: Run the metadata tests and type-aware dependent tests**

Run: `npm test -- src/lib/incident-metadata.test.ts src/lib/report-view.test.ts`

Expected: both test files PASS.

- [ ] **Step 5: Commit the metadata contract**

```bash
git add src/lib/incident-metadata.ts src/lib/incident-metadata.test.ts
git commit -m "feat: add incident icon metadata"
```

---

### Task 2: Icon-Aware Google Maps Markers

**Files:**
- Modify: `src/components/incident-map/map-canvas.tsx:50-55,96-100,289-324`
- Modify: `src/components/incident-map/map-canvas.test.tsx:6-90,252-279`
- Modify: `src/app/globals.css:38-63`

**Interfaces:**
- Consumes: `getIncidentMetadata(type: string): IncidentMetadata` from Task 1 and Google Maps `PinElement`/`AdvancedMarkerElement`.
- Produces: report marker content containing `.incident-report-marker__glyph`, the Lucide category SVG, `data-selected`, and cleanup through `MarkerEntry.iconRoot`.

- [ ] **Step 1: Extend the Google Maps mock and write the failing glyph/selection test**

In the hoisted `googleState`, add `pinOptions: [] as Array<Record<string, unknown>>`, reset it in `beforeEach`, and replace the mock pin constructor with:

```ts
class MockPinElement {
  constructor(options: { glyph?: HTMLElement } = {}) {
    googleState.pinOptions.push(options);
    const element = document.createElement('span');
    element.className = 'mock-google-pin';
    if (options.glyph) element.append(options.glyph);
    return element as unknown as MockPinElement;
  }
}
```

Add this test after the existing accessible-marker test:

```ts
it('renders the category glyph and selected marker state', async () => {
  const report: Report = {
    id: 'water-1',
    latitude: 36.2067,
    longitude: 36.2027,
    incident_type: 'Water',
    description: 'Su basıncı düşük.',
    photo_url: null,
    status: 'OPEN',
    confirmation_count: 3,
    created_at: '2026-07-31T07:00:00.000Z',
    updated_at: '2026-07-31T07:00:00.000Z',
  };
  const props = { ...baseProps, reports: [report], selectingLocation: false };
  const { rerender } = render(<MapCanvas {...props} />);

  const marker = await screen.findByRole('button', {
    name: 'Su arızası: Su basıncı düşük.',
  });
  await waitFor(() =>
    expect(marker.querySelector('.lucide-droplets')).not.toBeNull(),
  );
  expect(marker).toHaveAttribute('data-selected', 'false');

  rerender(<MapCanvas {...props} selectedReportId="water-1" />);
  await waitFor(() =>
    expect(
      screen.getByRole('button', {
        name: 'Su arızası: Su basıncı düşük.',
      }),
    ).toHaveAttribute('data-selected', 'true'),
  );
});
```

- [ ] **Step 2: Run the marker test and verify the red state**

Run: `npm test -- src/components/incident-map/map-canvas.test.tsx`

Expected: FAIL because the marker has no Lucide `Droplets` glyph.

- [ ] **Step 3: Render and clean up Lucide glyph roots in `MapCanvas`**

Import `createRoot`/`Root`, replace separate color/label imports with `getIncidentMetadata`, and update the marker lifecycle:

```tsx
import { createRoot, type Root } from 'react-dom/client';
import { getIncidentMetadata } from '@/lib/incident-metadata';

type MarkerEntry = {
  element: HTMLElement;
  handleClick: (event: Event) => void;
  iconRoot: Root;
  marker: google.maps.marker.AdvancedMarkerElement;
};

function clearMarkerEntries(entries: MarkerEntry[]) {
  entries.forEach(({ element, handleClick, iconRoot, marker }) => {
    element.removeEventListener('click', handleClick);
    iconRoot.unmount();
    marker.map = null;
  });
}
```

Inside `visibleReports.map`, construct the glyph before `PinElement`:

```tsx
const selected = report.id === selectedReportId;
const metadata = getIncidentMetadata(report.incident_type);
const Icon = metadata.icon;
const element = document.createElement('button');
element.type = 'button';
element.className = 'incident-report-marker';
element.dataset.selected = selected ? 'true' : 'false';
element.setAttribute(
  'aria-label',
  `${metadata.label} arızası: ${report.description}`,
);

const glyph = document.createElement('span');
glyph.className = 'incident-report-marker__glyph';
const iconRoot = createRoot(glyph);
iconRoot.render(<Icon aria-hidden="true" className="size-3.5" strokeWidth={2.6} />);
const pin = new markerLibrary.PinElement({
  background: metadata.color,
  borderColor: '#ffffff',
  glyph,
  glyphColor: '#ffffff',
  scale: 0.95,
});
element.append(pin);
```

Use `metadata.label` for the marker title and return `{ element, handleClick, iconRoot, marker }`.

- [ ] **Step 4: Add exact marker visual states and rerun tests**

Update `src/app/globals.css`:

```css
.incident-report-marker {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
  filter: drop-shadow(0 4px 5px rgb(16 33 59 / 0.28));
  transform: scale(0.95);
  transform-origin: 50% 100%;
  transition: filter 160ms ease, transform 160ms ease;
}

.incident-report-marker__glyph {
  display: grid;
  place-items: center;
  color: white;
}

.incident-report-marker:hover,
.incident-report-marker[data-selected='true'] {
  filter:
    drop-shadow(0 0 0.22rem rgb(255 255 255 / 0.98))
    drop-shadow(0 8px 8px rgb(16 33 59 / 0.36));
  transform: scale(1.1);
}
```

Run: `npm test -- src/components/incident-map/map-canvas.test.tsx src/lib/incident-metadata.test.ts`

Expected: both test files PASS; existing accessible marker click still passes.

- [ ] **Step 5: Commit the marker presentation**

```bash
git add src/components/incident-map/map-canvas.tsx src/components/incident-map/map-canvas.test.tsx src/app/globals.css
git commit -m "feat: show incident type icons on map markers"
```

---

### Task 3: Controlled Search, Detail, and Notice Components

**Files:**
- Modify: `src/components/incident-map/map-header.tsx:1-89`
- Modify: `src/components/incident-map/report-preview-sheet.tsx:1-137`
- Modify: `src/components/incident-map/status-notice.tsx:1-47`
- Modify: `src/components/incident-map/chrome.test.tsx:1-109`

**Interfaces:**
- Consumes: `getIncidentMetadata(type: string): IncidentMetadata` from Task 1.
- Produces: `MapHeaderProps.expanded`, `MapHeaderProps.onExpandedChange`, `ReportPreviewSheetProps.expanded`, `ReportPreviewSheetProps.onExpandedChange`, `ReportPreviewSheetProps.onFocusReport`, and `StatusNoticeProps.onDismiss`.

- [ ] **Step 1: Write failing component behavior tests**

Add `useState` to the React test imports and add controlled harnesses in `chrome.test.tsx`:

```tsx
function SearchHarness({ initialExpanded = false }) {
  const [expanded, setExpanded] = useState(initialExpanded);
  return (
    <MapHeader
      demoMode={false}
      expanded={expanded}
      onExpandedChange={setExpanded}
      onSearchChange={vi.fn()}
      onSearchSubmit={vi.fn()}
      searchError={null}
      searching={false}
      searchValue=""
    />
  );
}
```

Add these tests and update existing component renders with the new required props:

```tsx
it('opens and closes the controlled search panel accessibly', async () => {
  const user = userEvent.setup();
  render(<SearchHarness />);
  const trigger = screen.getByRole('button', { name: 'Adres ara' });
  expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await user.click(trigger);
  expect(screen.getByPlaceholderText('Adres veya mahalle ara')).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Aramayı kapat' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  await user.click(screen.getByRole('button', { name: 'Aramayı kapat' }));
  expect(screen.getByRole('button', { name: 'Adres ara' })).toHaveFocus();
});

it('keeps reporting available in a collapsed detail and focuses an expanded report', async () => {
  const onFocusReport = vi.fn();
  const user = userEvent.setup();
  const { rerender } = render(
    <ReportPreviewSheet
      canDelete={false}
      confirmed={false}
      confirmState="idle"
      expanded={false}
      onDelete={vi.fn()}
      onExpandedChange={vi.fn()}
      onFocusReport={onFocusReport}
      onReport={vi.fn()}
      onToggleConfirmation={vi.fn()}
      report={report}
    />,
  );
  expect(screen.getByRole('button', { name: 'Arıza Bildir' })).toBeVisible();
  expect(screen.getByText('Yol')).toBeVisible();
  expect(screen.queryByText(report.description)).not.toBeInTheDocument();

  rerender(
    <ReportPreviewSheet
      canDelete={false}
      confirmed={false}
      confirmState="idle"
      expanded
      onDelete={vi.fn()}
      onExpandedChange={vi.fn()}
      onFocusReport={onFocusReport}
      onReport={vi.fn()}
      onToggleConfirmation={vi.fn()}
      report={report}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Haritada göster' }));
  expect(onFocusReport).toHaveBeenCalledWith(report);
});

it('dismisses the current status notice', async () => {
  const onDismiss = vi.fn();
  const user = userEvent.setup();
  render(
    <StatusNotice
      notice={{ tone: 'success', message: 'Kaydedildi.' }}
      onDismiss={onDismiss}
    />,
  );
  await user.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run the chrome tests and verify the red state**

Run: `npm test -- src/components/incident-map/chrome.test.tsx`

Expected: FAIL because the controlled props and controls do not exist.

- [ ] **Step 3: Implement controlled search and dismissible notice**

In `map-header.tsx`, add `ChevronUp`, `useEffect`, and `useRef`; extend props with:

```ts
expanded: boolean;
onExpandedChange: (expanded: boolean) => void;
```

Use a stable id `map-search-panel`. When collapsed, return:

```tsx
<button
  aria-controls="map-search-panel"
  aria-expanded={false}
  className={`flex min-h-11 items-center gap-2 rounded-2xl border border-ink/10 bg-paper/95 px-4 text-sm font-extrabold text-ink shadow-civic backdrop-blur ${focusRing}`}
  onClick={() => onExpandedChange(true)}
  type="button"
>
  <Search aria-hidden="true" className="size-4 text-terracotta" />
  Adres ara
</button>
```

On the open header, set `id="map-search-panel"`, attach `inputRef` to the input, and add a minimum 44×44 close button with `aria-label="Aramayı kapat"`, `aria-controls="map-search-panel"`, `aria-expanded={true}`. Focus the input when `expanded` becomes true and remember/restore the compact trigger through a trigger ref when the panel closes.

In `status-notice.tsx`, import `X`, require `onDismiss: () => void`, give the message `className="min-w-0 flex-1"`, and append:

```tsx
<button
  aria-label="Bildirimi kapat"
  className="-m-2 grid size-11 shrink-0 place-items-center rounded-xl transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
  onClick={onDismiss}
  type="button"
>
  <X aria-hidden="true" className="size-4" />
</button>
```

- [ ] **Step 4: Implement collapsed/expanded incident detail**

In `report-preview-sheet.tsx`, import `ChevronDown`, `ChevronUp`, `LocateFixed`, and `getIncidentMetadata`; extend props with:

```ts
expanded: boolean;
onExpandedChange: (expanded: boolean) => void;
onFocusReport: (report: Report) => void;
```

For a report, use `const metadata = getIncidentMetadata(report.incident_type); const IncidentIcon = metadata.icon;`. Render the collapsed summary only when `report && !expanded`:

```tsx
<button
  aria-label="Arıza detayını aç"
  aria-controls="incident-detail-panel"
  aria-expanded={false}
  className="mb-3 flex min-h-11 w-full items-center gap-3 rounded-2xl border border-ink/10 bg-white/70 px-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
  onClick={() => onExpandedChange(true)}
  type="button"
>
  <span className="grid size-9 shrink-0 place-items-center rounded-xl text-white" style={{ backgroundColor: metadata.color }}>
    <IncidentIcon aria-hidden="true" className="size-4" />
  </span>
  <span className="min-w-0 flex-1 text-sm font-extrabold text-ink">{metadata.label}</span>
  <ChevronUp aria-hidden="true" className="size-4 text-ink/50" />
</button>
```

Wrap the full report body in `expanded` and a region with `id="incident-detail-panel"`. Its 44×44 close control uses `aria-label="Arıza detayını kapat"`, `aria-expanded={true}`, and calls `onExpandedChange(false)`. Replace the generic header `MapPin` with `IncidentIcon`. Add the focus action before confirmation/delete actions:

```tsx
<button
  className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-ink/15 bg-white px-4 text-sm font-extrabold text-ink transition hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
  onClick={() => onFocusReport(report)}
  type="button"
>
  <LocateFixed aria-hidden="true" className="size-4 text-terracotta" />
  Haritada göster
</button>
```

Keep the existing **Arıza Bildir** button outside the expanded conditional. When `report` is null, keep the existing instructional empty state above the button.

- [ ] **Step 5: Run and commit the controlled components**

Run: `npm test -- src/components/incident-map/chrome.test.tsx`

Expected: PASS, including status/alert semantics and one visible **Arıza Bildir** action.

```bash
git add src/components/incident-map/map-header.tsx src/components/incident-map/report-preview-sheet.tsx src/components/incident-map/status-notice.tsx src/components/incident-map/chrome.test.tsx
git commit -m "feat: add collapsible map panels and notices"
```

---

### Task 4: Responsive Panel and Map-Focus Orchestration

**Files:**
- Modify: `src/components/incident-map.tsx:1-446`
- Modify: `src/components/incident-map/incident-map.test.tsx:1-289`

**Interfaces:**
- Consumes: controlled component props from Task 3 and `MapCanvasHandle.flyTo(center: MapPoint, zoom?: number)`.
- Produces: `DESKTOP_MEDIA_QUERY = '(min-width: 768px)'`, responsive search behavior, marker-driven detail opening, notice dismissal, and report focus at zoom `16`.

- [ ] **Step 1: Add viewport control and focused-report test helpers**

In `incident-map.test.tsx`, add:

```ts
function setDesktopViewport(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockReturnValue({
      matches,
      media: '(min-width: 768px)',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

async function openSelectedReport(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: 'Arıza detayını aç' }),
  );
}
```

Call `setDesktopViewport(true)` in `beforeEach`. Update the mock marker button to retain **Yol arızasını seç** and update existing confirmation/deletion tests to call `openSelectedReport(user)` before looking for detail actions.

- [ ] **Step 2: Write failing responsive, selection, focus, and notice tests**

Add:

```tsx
it('uses mobile panel defaults and collapses search after choosing a result', async () => {
  setDesktopViewport(false);
  mocks.searchPlaces.mockResolvedValue([{
    placeName: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
    point: { lng: 36.1458, lat: 36.1302 },
  }]);
  const user = userEvent.setup();
  render(<IncidentMap />);

  expect(await screen.findByRole('button', { name: 'Adres ara' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  expect(screen.getByRole('button', { name: 'Arıza detayını aç' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Adres ara' }));
  await user.type(screen.getByPlaceholderText('Adres veya mahalle ara'), 'Harbiye');
  await user.click(screen.getByRole('button', { name: 'Ara', exact: true }));
  await user.click(await screen.findByRole('button', {
    name: 'Harbiye Mahallesi, Defne/Hatay, Türkiye',
  }));
  expect(screen.getByRole('button', { name: 'Adres ara' })).toBeVisible();
});

it('opens and focuses the selected marker report', async () => {
  const user = userEvent.setup();
  render(<IncidentMap />);
  await screen.findByRole('button', { name: 'Arıza detayını aç' });

  await user.click(screen.getByRole('button', { name: 'Yol arızasını seç' }));
  expect(screen.getByText(seedReport.description)).toBeVisible();
  expect(mocks.flyTo).toHaveBeenCalledWith({ lng: 36.2, lat: 36.2 }, 15);

  mocks.flyTo.mockClear();
  await user.click(screen.getByRole('button', { name: 'Haritada göster' }));
  expect(mocks.flyTo).toHaveBeenCalledWith({ lng: 36.2, lat: 36.2 }, 16);
  expect(screen.getByText(seedReport.description)).toBeVisible();
});

it('dismisses only the current notice and allows a later notice', async () => {
  const user = userEvent.setup();
  render(<IncidentMap />);
  await screen.findByText('HatayArıza');

  await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
  expect(screen.getByRole('status')).toHaveTextContent('Haritada arızanın olduğu noktaya dokunun.');
  await user.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
  expect(screen.queryByText('Haritada arızanın olduğu noktaya dokunun.')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Arıza Bildir' }));
  expect(screen.getByRole('status')).toHaveTextContent('Haritada arızanın olduğu noktaya dokunun.');
});
```

Extend the existing desktop address result test with `expect(screen.getByPlaceholderText('Adres veya mahalle ara')).toBeVisible()` after selection.

- [ ] **Step 3: Run the orchestration tests and verify the red state**

Run: `npm test -- src/components/incident-map/incident-map.test.tsx`

Expected: FAIL because panel state, marker auto-open, focus zoom `16`, and notice dismissal are not wired.

- [ ] **Step 4: Implement responsive state and event coordination**

Add near `HATAY_CENTER`:

```ts
const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';
const REPORT_FOCUS_ZOOM = 16;
```

Add state/refs inside `IncidentMap`:

```ts
const searchPreferenceSetRef = useRef(false);
const [desktopLayout, setDesktopLayout] = useState(false);
const [searchExpanded, setSearchExpanded] = useState(false);
const [detailExpanded, setDetailExpanded] = useState(false);
```

Add the responsive effect without resetting an explicit user choice on resize:

```ts
useEffect(() => {
  const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
  const syncLayout = () => setDesktopLayout(media.matches);
  setDesktopLayout(media.matches);
  if (!searchPreferenceSetRef.current) setSearchExpanded(media.matches);
  media.addEventListener('change', syncLayout);
  return () => media.removeEventListener('change', syncLayout);
}, []);
```

Add callbacks:

```ts
function changeSearchExpanded(expanded: boolean) {
  searchPreferenceSetRef.current = true;
  setSearchExpanded(expanded);
}

function focusReport(report: Report, zoom = REPORT_FOCUS_ZOOM) {
  if (!Number.isFinite(report.longitude) || !Number.isFinite(report.latitude)) {
    setNotice({ tone: 'error', message: 'Arızanın harita konumu geçersiz.' });
    return;
  }
  const location = { lng: report.longitude, lat: report.latitude };
  setCenter(location);
  mapRef.current?.flyTo(location, zoom);
}
```

Update `selectReport` to call `setDetailExpanded(true)` and `focusReport(report, 15)`. In `chooseSearchResult`, call `setSearchExpanded(false)` only when `!desktopLayout`. After deleting the selected report, call `setDetailExpanded(false)`.

Wire rendering exactly as follows:

```tsx
<MapHeader
  demoMode={demoMode}
  expanded={searchExpanded}
  onExpandedChange={changeSearchExpanded}
  onSearchChange={(value) => {
    setSearchValue(value);
    setSearchError(null);
    if (!value.trim()) setSearchResults([]);
  }}
  onSearchSubmit={() => void searchPlace()}
  searchError={searchError}
  searching={searching}
  searchValue={searchValue}
/>

{searchExpanded && searchResults.length > 0 ? (
  // existing result list
) : null}

<StatusNotice notice={notice} onDismiss={() => setNotice(null)} />

<ReportPreviewSheet
  canDelete={selectedReport ? ownedReportIds.includes(selectedReport.id) : false}
  confirmState={confirmState}
  confirmed={selectedReport ? confirmedReportIds.includes(selectedReport.id) : false}
  expanded={detailExpanded}
  onDelete={setReportPendingDeletion}
  onExpandedChange={setDetailExpanded}
  onFocusReport={(report) => focusReport(report)}
  onReport={startReport}
  onToggleConfirmation={(reportId) => void toggleSelectedReportConfirmation(reportId)}
  report={selectedReport}
/>
```

- [ ] **Step 5: Run affected suites and commit orchestration**

Run: `npm test -- src/components/incident-map/incident-map.test.tsx src/components/incident-map/chrome.test.tsx src/components/incident-map/map-canvas.test.tsx`

Expected: all affected suites PASS.

```bash
git add src/components/incident-map.tsx src/components/incident-map/incident-map.test.tsx
git commit -m "feat: coordinate responsive map panels"
```

---

### Task 5: Full Regression and Rendered Browser Verification

**Files:**
- Verify: all files changed in Tasks 1-4
- No planned production-file creation

**Interfaces:**
- Consumes: completed automated suites and running Next.js application.
- Produces: evidence that the approved mobile/desktop behavior, keyboard flow, marker visuals, focus action, and console state meet the specification.

- [ ] **Step 1: Run the complete automated suite**

Run: `npm test`

Expected: every Vitest suite passes with zero failures.

- [ ] **Step 2: Run static and production checks**

Run: `npm run lint`

Expected: exit code `0` with no ESLint errors.

Run: `npm run build`

Expected: exit code `0`; Next.js production compilation and TypeScript validation complete successfully.

- [ ] **Step 3: Start the app and verify the desktop flow**

Read and apply `browser:control-in-app-browser` and `build-web-apps:frontend-testing-debugging`, then start with `npm run dev` and inspect `http://localhost:3000/` at `1280×720`.

Verify in order:

1. Search is expanded; incident detail is a compact summary.
2. Selecting an address focuses the map and leaves search expanded.
3. Each visible category pin uses its approved icon.
4. Clicking a marker opens its detail, enlarges the selected pin, and shows a white ring/stronger shadow.
5. **Haritada göster** visibly centers and zooms the chosen incident without collapsing the detail.
6. Closing/reopening detail preserves **Arıza Bildir** as the single primary reporting action.
7. Closing a notice hides it; triggering another status shows a new notice.
8. Browser console contains no relevant JavaScript, React, Google Maps, or accessibility errors.

- [ ] **Step 4: Verify mobile layout and keyboard behavior**

At `390×844`, verify in order:

1. Search and detail start collapsed and the map remains the dominant surface.
2. **Adres ara** opens search; choosing a result closes it automatically.
3. The compact detail summary opens/closes without hiding **Arıza Bildir** or most of the map.
4. Notice close, detail toggle, search toggle, **Haritada göster**, and **Arıza Bildir** have at least 44×44 targets.
5. Tab/Shift+Tab reaches each new control with a visible focus ring; Enter/Space activates it.
6. Search focus moves to the input when opened and returns to **Adres ara** when closed.
7. No horizontal page scroll or panel/map-control overlap occurs.

- [ ] **Step 5: Confirm a clean handoff state**

Run: `git status --short`

Expected: no uncommitted source/test changes. If rendered QA exposed a defect, use `superpowers:systematic-debugging`, add a failing regression test, implement the smallest fix, rerun Steps 1-4, and commit only that verified fix with `git commit -m "fix: correct map panel regression"`.
