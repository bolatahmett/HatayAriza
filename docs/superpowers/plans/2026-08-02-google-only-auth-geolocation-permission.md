# Google-Only Auth and Mobile Geolocation Permission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hide Apple sign-in from citizens and make the mobile location button request browser permission while displaying the correct message for each geolocation failure.

**Architecture:** Keep Apple in the internal `AuthProviderName` union so it can be restored later, but render one explicit Google action in `AuthSheet`. Keep geolocation inside `IncidentMap`; classify `GeolocationPositionError.code` in a small pure message function and retain the existing user-initiated `getCurrentPosition` call so mobile browsers can show their native permission prompt.

**Tech Stack:** Next.js 16, React 19, TypeScript, Radix Dialog, browser Geolocation API, Vitest, Testing Library.

## Global Constraints

- Only "Google ile devam et" is visible in the authentication sheet.
- Apple remains supported by the internal auth provider type but has no visible button, label, icon, or pending state.
- The existing "Konumum" button is the only gesture that starts geolocation.
- Do not depend on the Permissions API; call `navigator.geolocation.getCurrentPosition` from the button action.
- Distinguish permission denied, position unavailable, timeout, unknown failure, and unsupported browser states.
- A failed location request must clear loading and must not move the map.
- Do not modify or stage `.codex-dev.stderr.log` or `.codex-dev.stdout.log`.

---

### Task 1: Render Google as the Only Sign-In Provider

**Files:**
- Modify: `src/components/auth/auth-sheet.test.tsx`
- Modify: `src/components/auth/auth-sheet.tsx`

**Interfaces:**
- Consumes: `AuthProviderName`, `PendingAuthIntent`, and `onProvider(provider: AuthProviderName)`.
- Produces: An auth sheet that can invoke `onProvider('google')` and never renders an Apple action.

- [ ] **Step 1: Change the auth sheet test to require Google-only behavior**

Replace the provider assertions in the first test with:

```tsx
expect(screen.getByRole('dialog', { name: 'Giriş yap' })).toBeVisible();
expect(screen.getByText(/e-posta adresiniz hesap güvenliği/i)).toBeVisible();
expect(
  screen.queryByRole('button', { name: /Apple ile/ }),
).not.toBeInTheDocument();

await user.click(screen.getByRole('button', { name: 'Google ile devam et' }));
expect(onProvider).toHaveBeenCalledTimes(1);
expect(onProvider).toHaveBeenCalledWith('google');
```

Rename the test to `offers only Google sign-in with the privacy explanation`. In the pending test, assert only that `Google ile bağlanılıyor…` is disabled and that no Apple button exists.

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
npm run test -- src/components/auth/auth-sheet.test.tsx
```

Expected: FAIL because `Apple ile devam et` is still rendered.

- [ ] **Step 3: Replace the provider loop with one Google button**

In `auth-sheet.tsx`, remove the `Apple` icon import and the provider record. Render one button whose state is:

```tsx
const disabled = pendingProvider !== null;
const googlePending = pendingProvider === 'google';
```

Use this button body and action:

```tsx
<button
  className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-ink/15 bg-white px-4 text-sm font-extrabold text-ink transition hover:bg-ink/[0.03] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta focus-visible:ring-offset-2"
  disabled={disabled}
  onClick={() => onProvider('google')}
  type="button"
>
  {googlePending ? (
    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
  ) : (
    <Chrome aria-hidden="true" className="size-5" />
  )}
  {googlePending ? 'Google ile bağlanılıyor…' : 'Google ile devam et'}
</button>
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run:

```bash
npm run test -- src/components/auth/auth-sheet.test.tsx
```

Expected: all AuthSheet tests pass.

- [ ] **Step 5: Commit the Google-only auth surface**

```bash
git add src/components/auth/auth-sheet.tsx src/components/auth/auth-sheet.test.tsx
git commit -m "feat: hide Apple sign-in"
```

### Task 2: Classify Mobile Geolocation Results

**Files:**
- Modify: `src/components/incident-map/incident-map.test.tsx`
- Modify: `src/components/incident-map.tsx`

**Interfaces:**
- Consumes: `navigator.geolocation.getCurrentPosition(success, failure, options)` and `GeolocationPositionError.code`.
- Produces: `geolocationFailureMessage(code: number): string` inside `incident-map.tsx`, plus existing map centering through `mapRef.current?.flyTo(point, 15)`.

- [ ] **Step 1: Add a successful geolocation behavior test**

Install a geolocation mock that captures the success callback, tap `Konumumu bul`, invoke success with latitude `36.2027` and longitude `36.1600`, then assert:

```tsx
let succeed: PositionCallback | undefined;
Object.defineProperty(navigator, 'geolocation', {
  configurable: true,
  value: {
    getCurrentPosition: vi.fn((success: PositionCallback) => {
      succeed = success;
    }),
  },
});
const user = userEvent.setup();
render(<IncidentMap />);

await user.click(await screen.findByRole('button', { name: 'Konumumu bul' }));
act(() => {
  succeed?.({
    coords: { latitude: 36.2027, longitude: 36.16 },
  } as GeolocationPosition);
});

expect(mocks.flyTo).toHaveBeenCalledWith(
  { lat: 36.2027, lng: 36.16 },
  15,
);
expect(screen.queryByText('Konumunuz bulunuyor…')).not.toBeInTheDocument();
```

- [ ] **Step 2: Add table-driven failure tests**

For each error code, capture the failure callback, tap `Konumumu bul`, invoke the callback, and assert the alert text and that `mocks.flyTo` was not called:

```tsx
it.each([
  [1, 'Konum izni kapalı. Tarayıcı veya site ayarlarından konum erişimini açıp tekrar deneyin.'],
  [2, 'Konumunuz belirlenemedi. GPS veya ağ bağlantınızı kontrol edip tekrar deneyin.'],
  [3, 'Konum alınırken zaman aşımı oluştu. Lütfen tekrar deneyin.'],
  [99, 'Konumunuz alınamadı. Lütfen tekrar deneyin.'],
] as const)('explains geolocation failure code %s', async (code, message) => {
  let fail: PositionErrorCallback | undefined;
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: vi.fn(
        (_success: PositionCallback, failure?: PositionErrorCallback | null) => {
          fail = failure ?? undefined;
        },
      ),
    },
  });
  const user = userEvent.setup();
  render(<IncidentMap />);

  await user.click(await screen.findByRole('button', { name: 'Konumumu bul' }));
  act(() => fail?.({ code } as GeolocationPositionError));

  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(mocks.flyTo).not.toHaveBeenCalled();
});
```

- [ ] **Step 3: Run the focused test and verify RED**

Run:

```bash
npm run test -- src/components/incident-map/incident-map.test.tsx
```

Expected: failure cases all receive the old generic permission-denied copy.

- [ ] **Step 4: Add a pure error-code classifier and use the real browser request**

Add outside `IncidentMap`:

```tsx
function geolocationFailureMessage(code: number): string {
  switch (code) {
    case 1:
      return 'Konum izni kapalı. Tarayıcı veya site ayarlarından konum erişimini açıp tekrar deneyin.';
    case 2:
      return 'Konumunuz belirlenemedi. GPS veya ağ bağlantınızı kontrol edip tekrar deneyin.';
    case 3:
      return 'Konum alınırken zaman aşımı oluştu. Lütfen tekrar deneyin.';
    default:
      return 'Konumunuz alınamadı. Lütfen tekrar deneyin.';
  }
}
```

Change the existing error callback to accept the error and use the classifier:

```tsx
(error) => {
  setIsLocating(false);
  setNotice({
    tone: 'warning',
    message: geolocationFailureMessage(error.code),
  });
},
```

Keep `getCurrentPosition` inside `locateCitizen` and retain `{ enableHighAccuracy: true, timeout: 10_000 }`. This user-initiated call is what triggers the native permission prompt when the browser permission state is `prompt`.

- [ ] **Step 5: Run the focused test and verify GREEN**

Run:

```bash
npm run test -- src/components/incident-map/incident-map.test.tsx
```

Expected: all IncidentMap tests pass, including success and all four failure codes.

- [ ] **Step 6: Commit the geolocation behavior**

```bash
git add src/components/incident-map.tsx src/components/incident-map/incident-map.test.tsx
git commit -m "fix: clarify mobile location permission errors"
```

### Task 3: Release Verification

**Files:**
- Verify only; no source files are expected to change.

**Interfaces:**
- Consumes: completed Google-only auth sheet and classified geolocation flow.
- Produces: release evidence for tests, lint, TypeScript, and production build.

- [ ] **Step 1: Run the full unit test suite**

```bash
npm run test
```

Expected: all test files and tests pass with zero failures.

- [ ] **Step 2: Run lint and TypeScript checks**

```bash
npm run lint
npm exec tsc -- --noEmit --incremental false
```

Expected: both commands exit with code 0.

- [ ] **Step 3: Run the production build**

```bash
npm run build
```

Expected: optimized Next.js build completes and includes `/auth/callback`.

- [ ] **Step 4: Inspect repository scope**

```bash
git status --short
git log -3 --oneline
```

Expected: only the pre-existing `.codex-dev.stderr.log` and `.codex-dev.stdout.log` modifications remain; the two feature commits are at the top of `main`.
