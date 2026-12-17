// The user's saved choices, kept in the browser's localStorage (a small
// key/value store per website that survives restarts). No server involved.
import type { Location } from './entur'
import { getCurrentPosition, type Coordinates } from './geolocation'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A chosen stop. Its name is saved too, so it can be shown without asking Entur again. */
export interface StopChoice {
  kind: 'stop'
  stopPlaceId: string
  name: string
}

/** One end of a trip: a chosen stop, or wherever the phone is right now. */
export type PlaceChoice = StopChoice | { kind: 'currentLocation' }

/** Where trips go from and to. Either side is null until the user has chosen it. */
export interface Route {
  from: PlaceChoice | null
  to: PlaceChoice | null
}

/** Which end of the route a picker edits. */
export type RouteSide = 'from' | 'to'

// ---------------------------------------------------------------------------
// Storage keys and limits
// ---------------------------------------------------------------------------

const FROM_KEY = 'raskestevei.from'
const TO_KEY = 'raskestevei.to'
// Where the start was saved before the destination could be chosen. Still read,
// so a start saved by an older version of the app is not lost.
const OLD_START_KEY = 'raskestevei.startPoint'
const RECENT_KEY = 'raskestevei.recentStops'
const TIMELINE_EXPANDED_KEY = 'raskestevei.timelineExpanded'

/** How many recently used stops are kept in storage. */
const MAX_RECENT_STORED = 5
/** How many are shown. More are stored, so some are left after hiding the current from/to. */
export const MAX_RECENT_SHOWN = 3

// ---------------------------------------------------------------------------
// Rules for places and routes (no storage involved, so easy to test)
// ---------------------------------------------------------------------------

/** Text to show for a place, e.g. "Oslo S" or "Min posisjon". */
export function placeLabel(place: PlaceChoice): string {
  return place.kind === 'stop' ? place.name : 'Min posisjon'
}

/** True when both are the same stop, or both are "current location". Null never matches. */
export function samePlace(a: PlaceChoice | null, b: PlaceChoice | null): boolean {
  if (a === null || b === null) {
    return false
  }
  if (a.kind === 'stop' && b.kind === 'stop') {
    return a.stopPlaceId === b.stopPlaceId
  }
  return a.kind === b.kind
}

/**
 * Sets one side of the route. Choosing what is already on the other side
 * swaps the two instead, so a trip never goes from a place to itself.
 * Returns a new Route; the given one is not changed.
 */
export function choosePlace(route: Route, side: RouteSide, place: PlaceChoice): Route {
  if (side === 'from') {
    const swap = samePlace(route.to, place)
    return { from: place, to: swap ? route.from : route.to }
  }
  const swap = samePlace(route.from, place)
  return { from: swap ? route.to : route.from, to: place }
}

/** Swaps from and to (the "flip" button). */
export function flipRoute(route: Route): Route {
  return { from: route.to, to: route.from }
}

/**
 * Puts a just-used stop first in the recent list, without duplicates, and
 * keeps the list short. "Current location" is not added: it is always offered anyway.
 */
export function addRecentPlace(recent: StopChoice[], place: PlaceChoice): StopChoice[] {
  if (place.kind !== 'stop') {
    return recent
  }
  const others = recent.filter((stop) => !samePlace(stop, place))
  return [place, ...others].slice(0, MAX_RECENT_STORED)
}

/** The recent stops worth showing: not the current from or to (that would be redundant). */
export function recentPlacesToShow(recent: StopChoice[], route: Route): StopChoice[] {
  return recent
    .filter((stop) => !samePlace(stop, route.from) && !samePlace(stop, route.to))
    .slice(0, MAX_RECENT_SHOWN)
}

/**
 * Turns a place into a location Entur can plan with. For "current location"
 * this asks for the phone's position, which can fail (GeolocationError).
 * `getPosition` is replaceable so tests need no real GPS.
 */
export async function placeToLocation(
  place: PlaceChoice,
  getPosition: () => Promise<Coordinates> = getCurrentPosition,
): Promise<Location> {
  if (place.kind === 'stop') {
    return { kind: 'stop', stopPlaceId: place.stopPlaceId }
  }
  const position = await getPosition()
  return { kind: 'coordinates', latitude: position.latitude, longitude: position.longitude }
}

// ---------------------------------------------------------------------------
// Loading and saving. `storage` defaults to the browser's localStorage;
// tests pass an in-memory one instead.
// ---------------------------------------------------------------------------

export function loadRoute(storage: Storage = localStorage): Route {
  const from = parsePlace(storage.getItem(FROM_KEY)) ?? parsePlace(storage.getItem(OLD_START_KEY))
  const to = parsePlace(storage.getItem(TO_KEY))
  return { from, to }
}

export function saveRoute(route: Route, storage: Storage = localStorage): void {
  savePlace(FROM_KEY, route.from, storage)
  savePlace(TO_KEY, route.to, storage)
  storage.removeItem(OLD_START_KEY) // now saved under FROM_KEY
}

export function loadRecentPlaces(storage: Storage = localStorage): StopChoice[] {
  const value = parseJson(storage.getItem(RECENT_KEY))
  if (!Array.isArray(value)) {
    return []
  }
  const stops: StopChoice[] = []
  for (const item of value) {
    const place = toPlaceChoice(item)
    if (place?.kind === 'stop') {
      stops.push(place)
    }
  }
  return stops.slice(0, MAX_RECENT_STORED)
}

export function saveRecentPlaces(recent: StopChoice[], storage: Storage = localStorage): void {
  storage.setItem(RECENT_KEY, JSON.stringify(recent))
}

/** Whether the main card shows every step (true) or the one-line route (false, the default). */
export function loadTimelineExpanded(storage: Storage = localStorage): boolean {
  return storage.getItem(TIMELINE_EXPANDED_KEY) === 'true'
}

export function saveTimelineExpanded(expanded: boolean, storage: Storage = localStorage): void {
  storage.setItem(TIMELINE_EXPANDED_KEY, String(expanded))
}

/**
 * Turns saved JSON text back into a PlaceChoice. Anything unexpected gives null,
 * so a corrupt or outdated value never crashes the app.
 */
export function parsePlace(text: string | null): PlaceChoice | null {
  return toPlaceChoice(parseJson(text))
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function savePlace(key: string, place: PlaceChoice | null, storage: Storage): void {
  if (place === null) {
    storage.removeItem(key)
  } else {
    // localStorage stores only strings, so the object is saved as JSON text.
    storage.setItem(key, JSON.stringify(place))
  }
}

/** JSON.parse that gives null instead of throwing on missing or broken text. */
function parseJson(text: string | null): unknown {
  if (text === null) {
    return null
  }
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** Checks that a parsed value has the shape of a PlaceChoice, and copies only the known fields. */
function toPlaceChoice(value: unknown): PlaceChoice | null {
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
