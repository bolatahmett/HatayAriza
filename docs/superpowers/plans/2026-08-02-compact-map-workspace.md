# Compact Map Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make open incidents compact, move account actions to the top-right, and add extended zoom plus selectable map types without reducing map usability.

**Architecture:** `IncidentMap` owns only layout-level disclosure state and composes independent top-left, top-right, right-edge, and bottom surfaces. `IncidentDiscoverySheet` owns its compact/expanded presentation through controlled props. `MapControls` emits semantic commands while `MapCanvas` encapsulates Google Maps zoom and map-type APIs behind its imperative handle.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS, Google Maps JavaScript API, Vitest, Testing Library.

## Global Constraints

- Preserve the existing HatayArıza palette, typography, Lucide icon family, focus rings, report selection, address search, geolocation, and reporting flows.
- Open incidents start collapsed on mobile and desktop while their total and `Arıza Bildir` remain visible.
- Account information and sign-in/sign-out actions occupy an independent top-right surface.
- Map types are exactly `roadmap`, `satellite`, and `terrain`, labelled `Standart`, `Uydu`, and `Arazi`.
- Google Maps uses `minZoom: 9` and `maxZoom: 22`; custom controls have at least 44×44 pixel targets.
- Do not add dependencies or persist these UI preferences.

---

### Task 1: Controlled compact incident discovery surface

**Files:**
- Modify: `src/components/incident-map/incident-discovery-sheet.tsx`
- Modify: `src/components/incident-map/chrome.test.tsx`
- Modify: `src/components/incident-map.tsx`

**Interfaces:**
- Consumes: existing report/category callbacks and `Report[]`.
- Produces: `expanded: boolean` and `onExpandedChange(expanded: boolean): void` props on `IncidentDiscoverySheet`.

- [ ] **Step 1: Write failing component tests**

Add tests that render the sheet with `expanded={false}`, assert the category buttons are absent while `Açık bildirimler`, the literal open total, and `Arıza Bildir` are visible, then click `Açık bildirimleri göster` and assert `onExpandedChange(true)`. Add an expanded harness test that closes through `Açık bildirimleri gizle` without losing the selected category.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- src/components/incident-map/chrome.test.tsx`

Expected: FAIL because the new controlled props and disclosure controls do not exist.

- [ ] **Step 3: Implement the minimal controlled surface**

Add the controlled props, compute the total from open counts, render a compact summary header in both states, hide category/list content when collapsed, retain the CTA, and wire accessible disclosure names plus `aria-expanded`/`aria-controls`.

- [ ] **Step 4: Compose disclosure state in IncidentMap**

Add `const [incidentsExpanded, setIncidentsExpanded] = useState(false)` and pass it to `IncidentDiscoverySheet`. Adjust bottom wrapper spacing only as needed to keep the compact surface inside safe areas.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run: `npm test -- src/components/incident-map/chrome.test.tsx src/components/incident-map/incident-map.test.tsx`

Expected: PASS with no warnings.

### Task 2: Extended camera and map-type controls

**Files:**
- Modify: `src/components/incident-map/map-canvas.tsx`
- Modify: `src/components/incident-map/map-canvas.test.tsx`
- Modify: `src/components/incident-map/map-controls.tsx`
- Modify: `src/components/incident-map/chrome.test.tsx`
- Modify: `src/components/incident-map.tsx`

**Interfaces:**
- Consumes: Google Maps `getZoom`, `setZoom`, and `setMapTypeId`.
- Produces: `MapCanvasHandle.zoomIn(): void`, `zoomOut(): void`, `setMapType(mapType: MapType): void`; exported `MapType = 'roadmap' | 'satellite' | 'terrain'`.

- [ ] **Step 1: Write failing MapCanvas behavior tests**

Extend the Google Map fake with literal zoom state, `getZoom`, and `setMapTypeId`. Assert initialization receives `minZoom: 9`, `maxZoom: 22`, `zoomControl: false`; invoking handle commands changes `11.5 → 12.5 → 11.5`, clamps at 9/22, and applies each literal map type.

- [ ] **Step 2: Run the MapCanvas test and verify RED**

Run: `npm test -- src/components/incident-map/map-canvas.test.tsx`

Expected: FAIL because the handle commands and extended map bounds are absent.

- [ ] **Step 3: Implement the MapCanvas command boundary**

Export `MapType`, add the three handle methods, normalize non-number zoom to `11.5`, clamp zoom changes to `[9, 22]`, call `setMapTypeId`, and set `minZoom`, `maxZoom`, `zoomControl`, and `mapTypeControl` explicitly in map options.

- [ ] **Step 4: Write failing MapControls interaction tests**

Assert unique `Yakınlaştır`, `Uzaklaştır`, and `Harita türü: Standart` buttons; assert the layer button opens options, `Uydu` invokes `onMapTypeChange('satellite')`, selected option has `aria-pressed=true`, and the layer surface closes after selection.

- [ ] **Step 5: Run the chrome test and verify RED**

Run: `npm test -- src/components/incident-map/chrome.test.tsx`

Expected: FAIL because camera and layer controls are absent.

- [ ] **Step 6: Implement MapControls and compose commands**

Add Lucide `Plus`, `Minus`, `Layers3`, and `Map`/`Satellite`/`Mountain` icons in a compact right-edge group. Keep map type as controlled state in `IncidentMap`, invoke the new ref methods, and preserve `Konumumu bul` as one unique button.

- [ ] **Step 7: Run focused tests and verify GREEN**

Run: `npm test -- src/components/incident-map/map-canvas.test.tsx src/components/incident-map/chrome.test.tsx src/components/incident-map/incident-map.test.tsx`

Expected: PASS with no warnings.

### Task 3: Independent top-right account surface and responsive polish

**Files:**
- Modify: `src/components/auth/account-control.tsx`
- Modify: `src/components/auth/account-control.test.tsx`
- Modify: `src/components/incident-map.tsx`
- Modify: `src/components/incident-map/incident-map.test.tsx`

**Interfaces:**
- Consumes: existing `AuthStatus`, masked email, sign-in and sign-out callbacks.
- Produces: compact status variants that fit the top-right layout without changing authentication behavior.

- [ ] **Step 1: Write failing layout and compact-state tests**

Add an `IncidentMap` test that asserts the account control is inside `aria-label="Hesap işlemleri"`, the search is inside `aria-label="Harita araması"`, and neither contains the other. Add `AccountControl` assertions for compact loading/unavailable accessible names and no full-width text behavior.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `npm test -- src/components/auth/account-control.test.tsx src/components/incident-map/incident-map.test.tsx`

Expected: FAIL because semantic layout regions and compact states do not exist.

- [ ] **Step 3: Implement the independent responsive surfaces**

Split the current top wrapper into absolute top-left search, top-right account, and right-edge tool containers. Keep status notices below search without coupling account width to it. Refine account classes for truncation and compact status icons/text while preserving existing button names and handlers.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- src/components/auth/account-control.test.tsx src/components/incident-map/incident-map.test.tsx`

Expected: PASS with no warnings.

### Task 4: Full regression and visual verification

**Files:**
- Modify only files required by evidence from verification.

**Interfaces:**
- Consumes: completed compact workspace behavior.
- Produces: verified desktop and mobile UI with no functional regressions.

- [ ] **Step 1: Run automated verification**

Run: `npm test`

Expected: all Vitest files and tests pass.

Run: `npm run lint`

Expected: ESLint exits 0 with no errors.

Run: `npm run build`

Expected: Next.js production build exits 0.

- [ ] **Step 2: Verify the desktop workflow in Browser/IAB**

At 1280×720 assert: search is top-left; account is top-right; compact incidents show their total and CTA; disclosure expands/collapses; zoom commands change the Google Maps link zoom level or visible camera state; each map type visibly changes/selects; no overlap or horizontal scroll appears.

- [ ] **Step 3: Verify the mobile workflow in Browser/IAB**

At 390×844 assert: search and account do not overlap; right-edge tools stay above the bottom surface; compact incidents leave most of the map visible; expanded content scrolls; reporting, location and map-type controls remain reachable.

- [ ] **Step 4: Inspect screenshots and fix visual drift**

Capture desktop and mobile screenshots, inspect them with `view_image`, compare layout, copy, typography, palette, icon treatment, spacing, responsive behavior, and controls against the design spec, then repair every material mismatch and repeat automated checks affected by edits.
