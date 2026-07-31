# Map Incident Discovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show confirmation count and active duration on every open map marker, open incident details in a Google Maps popup, and replace the bottom detail sheet with category counts and confirmation-ranked incident lists.

**Architecture:** Pure report grouping, ordering, and duration formatting stay in `report-view`. `IncidentDiscoverySheet` owns only the two-level category/list presentation; `IncidentMap` coordinates selected category/report and imperative map focus. `MapCanvas` owns Advanced Marker DOM, InfoWindow lifecycle, and a React-rendered popup that preserves confirmation and deletion actions.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5.7, Tailwind CSS 3.4, Google Maps JavaScript API Advanced Markers and InfoWindow, Lucide React, Vitest 4, Testing Library.

## Global Constraints

- Only `OPEN` reports appear in counts, category lists, and map markers.
- Category lists sort by `confirmation_count` descending, then `created_at` descending.
- Marker labels use the compact `✓ {count} · {duration}` form.
- Marker popup shows type, description, status, active duration, and confirmation count.
- Selecting a list row focuses the report at zoom `16` and opens its popup.
- `Arıza Bildir` stays visible on both discovery levels.
- Existing confirm, undo-confirm, delete, search, locate, and compose flows remain available.
- Add no dependency, route, map provider, account flow, or incident category.
- New user-facing copy and accessible names are Turkish.

---

### Task 1: Report Discovery Rules

**Files:**
- Modify: `src/lib/report-view.ts`
- Test: `src/lib/report-view.test.ts`

**Interfaces:**
- Consumes: `Report`, `IncidentType`, `INCIDENT_FILTERS`.
- Produces: `formatActiveDuration(isoDate: string, now?: Date): string`, `getOpenIncidentCounts(reports: Report[]): Array<{ type: IncidentType; count: number }>`, and `getOpenReportsByType(reports: Report[], type: IncidentType): Report[]`.

- [ ] **Step 1: Write failing tests for duration, open-only counts, and stable ranked ordering**

```ts
expect(formatActiveDuration('2026-07-30T05:00:00.000Z', NOW)).toBe('5 sa');
expect(getOpenIncidentCounts([...reports, resolved])).toEqual([
  { type: 'Water', count: 1 },
  { type: 'Road', count: 1 },
]);
expect(getOpenReportsByType(rankedReports, 'Water').map(({ id }) => id)).toEqual([
  'most-confirmed-newer',
  'most-confirmed-older',
  'least-confirmed',
]);
```

- [ ] **Step 2: Run the focused test and confirm RED**

Run: `npm test -- src/lib/report-view.test.ts`

Expected: FAIL because the three discovery helpers are not exported.

- [ ] **Step 3: Implement the pure helpers without mutating input arrays**

Use `INCIDENT_FILTERS` minus `All` for display order, filter `status === 'OPEN'`, and copy before sorting. Invalid dates return `Süre bilinmiyor`; durations below one hour return `<1 sa`, below 24 hours return `{n} sa`, otherwise `{n} gün`.

- [ ] **Step 4: Run the focused tests and confirm GREEN**

Run: `npm test -- src/lib/report-view.test.ts`

Expected: PASS.

### Task 2: Two-Level Incident Discovery Sheet

**Files:**
- Create: `src/components/incident-map/incident-discovery-sheet.tsx`
- Modify: `src/components/incident-map/chrome.test.tsx`

**Interfaces:**
- Consumes: Task 1 helpers plus `reports`, `selectedType`, and `selectedReportId`.
- Produces: `IncidentDiscoverySheet` with callbacks `onSelectType(type)`, `onBack()`, `onSelectReport(report)`, and `onReport()`.

- [ ] **Step 1: Write failing component tests**

Render two open water reports, one open road report, and one resolved water report. Assert category buttons read `Su, 2 arıza` and `Yol, 1 arıza`; click `Su`; assert water rows are ordered by confirmations; click `Türlere dön`; assert categories return; assert `Arıza Bildir` is present in both states.

- [ ] **Step 2: Run the focused component test and confirm RED**

Run: `npm test -- src/components/incident-map/chrome.test.tsx`

Expected: FAIL because `IncidentDiscoverySheet` does not exist.

- [ ] **Step 3: Implement the accessible two-level sheet**

Use real buttons, `aria-pressed` on the selected row, type metadata icons/colors, a `max-h` scroll region for incidents, and one fixed primary report button below the scroll region. Empty categories are omitted.

- [ ] **Step 4: Run the focused component test and confirm GREEN**

Run: `npm test -- src/components/incident-map/chrome.test.tsx`

Expected: PASS.

### Task 3: Marker Labels and Interactive InfoWindow

**Files:**
- Create: `src/components/incident-map/incident-popup.tsx`
- Modify: `src/components/incident-map/map-canvas.tsx`
- Modify: `src/components/incident-map/map-canvas.test.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: `formatActiveDuration`, the selected report ID, confirmation state, ownership, and popup action callbacks.
- Produces: marker label DOM, one managed Google Maps `InfoWindow`, and `onReportSelect(reportId: string | null)` for selection/close coordination.

- [ ] **Step 1: Extend the Google Maps test double and add failing behavior tests**

Assert an open marker exposes visible `✓ 3` and `5 sa`; a resolved report has no marker; a selected report opens an InfoWindow containing type, description, `Açık`, active duration, and `3 kişi doğruladı`; popup confirmation and delete buttons invoke the supplied callbacks.

- [ ] **Step 2: Run the focused map tests and confirm RED**

Run: `npm test -- src/components/incident-map/map-canvas.test.tsx`

Expected: FAIL because marker labels, InfoWindow rendering, and popup actions are absent.

- [ ] **Step 3: Implement marker label and popup lifecycle**

Append a compact text badge beside each `PinElement`. Keep report IDs on marker entries, create one `InfoWindow` for the selected report, render `IncidentPopup` into its content host with `createRoot`, open it against the selected Advanced Marker, and unmount/close/remove listeners on every effect cleanup.

- [ ] **Step 4: Add responsive marker and popup styles**

Keep labels readable near normal zoom, reduce padding/font size under narrow viewports, add a selected-state ring, and style popup content without overriding Google Maps global layout.

- [ ] **Step 5: Run the focused map tests and confirm GREEN**

Run: `npm test -- src/components/incident-map/map-canvas.test.tsx`

Expected: PASS with no React cleanup warnings.

### Task 4: IncidentMap Coordination and Regression Coverage

**Files:**
- Modify: `src/components/incident-map.tsx`
- Modify: `src/components/incident-map/incident-map.test.tsx`
- Modify: `src/components/incident-map/chrome.test.tsx`

**Interfaces:**
- Consumes: `IncidentDiscoverySheet` and the expanded `MapCanvas` contract.
- Produces: category-to-map filtering, list-to-marker popup selection, and preserved report actions.

- [ ] **Step 1: Update the map mock and write failing orchestration tests**

Load water and road reports; select `Su`; assert only water rows are shown in descending confirmation order; click a row; assert `flyTo({ lng, lat }, 16)` and selected marker ID propagation; invoke marker selection and assert the matching report row becomes selected; verify popup callbacks still confirm/unconfirm and open delete confirmation.

- [ ] **Step 2: Run the focused orchestration tests and confirm RED**

Run: `npm test -- src/components/incident-map/incident-map.test.tsx`

Expected: FAIL because the discovery sheet is not wired and marker popup action props are absent.

- [ ] **Step 3: Replace the bottom preview sheet with discovery coordination**

Remove the redundant top category filter. Add `selectedIncidentType`, keep no default report selection after initial fetch, set map filter from the discovery selection, focus list selections at zoom `16`, clear selection when the InfoWindow closes, and pass confirm/delete state into `MapCanvas`.

- [ ] **Step 4: Update regression tests for the new interaction surface**

Drive confirmation, undo, deletion, marker focus, invalid-coordinate feedback, and reporting through the discovery/popup controls while retaining search, responsive search, geolocation, composer, and notice tests.

- [ ] **Step 5: Run all automated checks**

Run: `npm test && npm run lint && npm run build`

Expected: all tests pass, ESLint exits zero, and Next.js production build succeeds.

### Task 5: Rendered Browser Verification

**Files:**
- No repository files; screenshots are saved outside the repository.

**Interfaces:**
- Consumes: the running app and Browser plugin.
- Produces: desktop/mobile evidence for the approved flow.

- [ ] **Step 1: Open the local app in the in-app Browser**

The flow under test is: `/` → choose an incident type → choose a ranked incident → map zooms and its popup opens.

- [ ] **Step 2: Verify desktop at `1280×720`**

Check page identity, meaningful DOM, no framework overlay, console health, visible marker labels, category counts, ranking, popup content, and report action availability.

- [ ] **Step 3: Verify mobile at `390×844`**

Check the same flow plus panel height, list scrolling, map visibility, marker readability, popup clipping, and the fixed `Arıza Bildir` action.

- [ ] **Step 4: Capture evidence and report residual risk**

Take one category view and one selected-popup screenshot at useful viewports. Record any Google Maps network/API warning separately from application console errors.
