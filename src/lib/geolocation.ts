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

/**
 * Asks the browser for the current position.
 * The browser API uses callbacks; wrapping it in a Promise lets callers use `await`,
 * much like completing a CompletableFuture from a callback in Java.
 */
export function getCurrentPosition(): Promise<Coordinates> {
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
        timeout: 10_000, // give up after 10 seconds
        maximumAge: 60_000, // a position up to a minute old is fine (faster, saves battery)
      },
    )
  })
}
