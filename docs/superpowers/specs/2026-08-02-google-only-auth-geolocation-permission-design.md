# Google-Only Auth and Mobile Geolocation Permission Design

## Goal

Keep Apple sign-in unavailable to citizens for now and make the mobile
"Konumum" action request location access correctly while reporting accurate
failure reasons.

## Authentication UI

- The authentication sheet shows only "Google ile devam et".
- Apple remains a supported internal auth provider type so it can be restored
  later without redesigning the authentication flow.
- No Apple button, label, icon, or pending state is rendered to citizens.
- Google pending and error behavior remains unchanged.

## Geolocation Flow

The existing "Konumum" button remains the single user gesture that starts the
location flow.

1. On tap, the application calls `navigator.geolocation.getCurrentPosition`.
   When browser permission is in the prompt state, this call triggers the
   browser or operating system permission request.
2. A successful result centers and zooms the map as it does today.
3. Failures are handled by `GeolocationPositionError.code`:
   - `PERMISSION_DENIED`: explain that location access is off and must be
     enabled in the browser/site settings before trying again.
   - `POSITION_UNAVAILABLE`: explain that the device could not determine its
     location and suggest retrying where GPS/network reception is available.
   - `TIMEOUT`: explain that the request timed out and invite the citizen to
     retry.
   - Unknown errors use a neutral location failure message.
4. Browsers without geolocation support keep the existing unsupported-browser
   warning.

The design does not depend on the Permissions API because its behavior and
availability differ across mobile browsers. The user-initiated geolocation call
is the permission request. A previously denied browser permission cannot be
reopened programmatically, so the application provides settings guidance
instead of falsely claiming that it requested access again.

## Error and Loading Behavior

- The button is disabled while a location request is active.
- Every success or failure clears the loading state.
- Only a true permission denial uses the permission warning.
- A failed request does not move the map or change a selected report location.

## Testing

- Auth sheet tests verify that Google is visible and actionable while Apple is
  absent, including during Google pending state.
- Incident map tests verify the geolocation request occurs only after a user
  taps the button.
- Separate tests cover permission denied, position unavailable, timeout, and a
  successful location result.
- Full unit tests, lint, TypeScript checks, and production build are required
  before release.

## Out of Scope

- Enabling or configuring Apple OAuth.
- A custom pre-permission dialog.
- Automatically opening browser or operating-system settings, which web apps
  cannot do reliably.
