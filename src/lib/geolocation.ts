// Gets the phone's position through the browser's Geolocation API.
// The browser asks the user for permission the first time. It only works on
// https:// pages (and on localhost while developing).

export interface Coordinates {
  latitude: number
  longitude: number
}

/** Thrown when the position cannot be found; the message is shown to the user. */
export class GeolocationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeolocationError'
  }
}

// Error codes defined by the Geolocation API (GeolocationPositionError.code).
const PERMISSION_DENIED = 1
const POSITION_UNAVAILABLE = 2
const TIMEOUT = 3

/** Norwegian message for a Geolocation API error code. */
export function positionErrorMessage(code: number): string {
  switch (code) {
    case PERMISSION_DENIED:
      return 'Appen har ikke tilgang til posisjonen din. Gi tilgang i innstillingene, eller velg et stoppested.'
    case POSITION_UNAVAILABLE:
      return 'Fant ikke posisjonen din akkurat nå.'
    case TIMEOUT:
      return 'Det tok for lang tid å finne posisjonen din.'
    default:
      return 'Kunne ikke finne posisjonen din.'
  }
}

/** How long to wait for a position by default (e.g. after tapping a button in settings). */
const DEFAULT_TIMEOUT_MS = 10_000
/** How long to wait when choosing the direction on opening: the trips refresh only after this. */
const ON_OPEN_TIMEOUT_MS = 5_000

/**
 * Asks the browser for the current position, giving up after `timeoutMs`.
 * The browser API uses callbacks; wrapping it in a Promise lets callers use `await`,
 * much like completing a CompletableFuture from a callback in Java.
 */
export function getCurrentPosition(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new GeolocationError('Denne nettleseren kan ikke finne posisjonen din.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      (error) => reject(new GeolocationError(positionErrorMessage(error.code))),
      {
        timeout: timeoutMs,
        maximumAge: 60_000, // a position up to a minute old is fine (faster, saves battery)
      },
    )
  })
}

/** Whether the app may use the position: as the browser reports it, without asking the user. */
export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unknown'

/**
 * Reads the location permission without showing a prompt. "prompt" means the
 * user hasn't decided yet (asking would show the dialog). "unknown" means the
 * browser can't tell us.
 */
export async function getPermissionState(): Promise<PermissionState> {
  try {
    // `navigator.permissions` is missing in some older browsers, hence the check.
    if (!navigator.permissions) {
      return 'unknown'
    }
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return status.state
  } catch {
    return 'unknown'
  }
}

/**
 * The current position, but only if permission is already granted; otherwise
 * null. Never shows a prompt, so it is safe to call on every app open.
 * Also null if finding the position fails or takes longer than ON_OPEN_TIMEOUT_MS.
 */
export async function getPositionIfAllowed(): Promise<Coordinates | null> {
  if ((await getPermissionState()) !== 'granted') {
    return null
  }
  try {
    return await getCurrentPosition(ON_OPEN_TIMEOUT_MS)
  } catch {
    return null
  }
}
