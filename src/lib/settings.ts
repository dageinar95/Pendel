// The user's saved choices, kept in the browser's localStorage (a small
// key/value store per website that survives restarts). No server involved.
import type { Location } from './entur'
import { getCurrentPosition, type Coordinates } from './geolocation'

/**
 * Where trips start: a chosen stop, or wherever the phone is right now.
 * The stop's name is saved too, so it can be shown without asking Entur again.
 */
export type StartPoint =
  | { kind: 'stop'; stopPlaceId: string; name: string }
  | { kind: 'currentLocation' }

const START_POINT_KEY = 'raskestevei.startPoint'

/** Text to show for a start point, e.g. "Oslo S" or "Min posisjon". */
export function startPointLabel(startPoint: StartPoint): string {
  return startPoint.kind === 'stop' ? startPoint.name : 'Min posisjon'
}

/**
 * Turns a start point into a location Entur can plan from. For "current
 * location" this asks for the phone's position, which can fail (GeolocationError).
 * `getPosition` is replaceable so tests need no real GPS.
 */
export async function startPointToLocation(
  startPoint: StartPoint,
  getPosition: () => Promise<Coordinates> = getCurrentPosition,
): Promise<Location> {
  if (startPoint.kind === 'stop') {
    return { kind: 'stop', stopPlaceId: startPoint.stopPlaceId }
  }
  const position = await getPosition()
  return { kind: 'coordinates', latitude: position.latitude, longitude: position.longitude }
}

/**
 * Reads the saved start point, or null if none is saved (or it is unreadable).
 * `storage` defaults to the browser's localStorage; tests pass an in-memory one.
 */
export function loadStartPoint(storage: Storage = localStorage): StartPoint | null {
  return parseStartPoint(storage.getItem(START_POINT_KEY))
}

export function saveStartPoint(startPoint: StartPoint, storage: Storage = localStorage): void {
  // localStorage stores only strings, so the object is saved as JSON text.
  storage.setItem(START_POINT_KEY, JSON.stringify(startPoint))
}

/**
 * Turns saved JSON text back into a StartPoint. Anything unexpected gives null,
 * so a corrupt or outdated value never crashes the app.
 */
export function parseStartPoint(text: string | null): StartPoint | null {
  if (text === null) {
    return null
  }

  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }

  // `unknown` forces us to check the shape before using it, like instanceof checks in Java.
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const data = value as Record<string, unknown>

  if (data.kind === 'currentLocation') {
    return { kind: 'currentLocation' }
  }
  if (data.kind === 'stop' && typeof data.stopPlaceId === 'string' && typeof data.name === 'string') {
    return { kind: 'stop', stopPlaceId: data.stopPlaceId, name: data.name }
  }
  return null
}

const TIMELINE_EXPANDED_KEY = 'raskestevei.timelineExpanded'

/** Whether the main card shows every step (true) or the one-line route (false, the default). */
export function loadTimelineExpanded(storage: Storage = localStorage): boolean {
  return storage.getItem(TIMELINE_EXPANDED_KEY) === 'true'
}

export function saveTimelineExpanded(expanded: boolean, storage: Storage = localStorage): void {
  storage.setItem(TIMELINE_EXPANDED_KEY, String(expanded))
}
