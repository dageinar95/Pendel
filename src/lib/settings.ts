// The user's saved choices, kept in the browser's localStorage (a small
// key/value store per website that survives restarts). No server involved.
import type { Location, PlaceSearchResult } from './entur'
import { getCurrentPosition, type Coordinates } from './geolocation'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A chosen stop. Its name is saved too, so it can be shown without asking Entur again. */
export interface StopChoice {
  kind: 'stop'
  stopPlaceId: string
  name: string
  // Where the stop is. Saved for new choices (needed to tell which saved place is
  // nearest); `?` because stops saved by older versions of the app lack them.
  latitude?: number
  longitude?: number
}

/** A chosen street address, e.g. a home address. Trips are planned from its coordinates. */
export interface AddressChoice {
  kind: 'address'
  /** Entur's id for the address, used to tell two addresses apart. */
  id: string
  name: string
  latitude: number
  longitude: number
}

/** A place with a fixed position: a stop or an address. */
export type FixedPlace = StopChoice | AddressChoice

/** One end of a trip: a fixed place, or wherever the phone is right now. */
export type PlaceChoice = FixedPlace | { kind: 'currentLocation' }

/** A ready-made choice offered at the top of a search list, e.g. "🏠 Hjem". */
export interface PlaceShortcut {
  icon: string
  label: string
  place: FixedPlace
}

/** The user's own places, set on the settings page. Null until set. */
export interface SavedPlaces {
  home: FixedPlace | null
  work: FixedPlace | null
}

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

// Every key starts with this, so the app's data is easy to tell apart.
const KEY_PREFIX = 'pendel.'
// The prefix used while the app was called "RaskesteVei". See migrateOldStorageKeys.
const OLD_KEY_PREFIX = 'raskestevei.'

const FROM_KEY = 'pendel.from'
const TO_KEY = 'pendel.to'
// Where the start was saved before the destination could be chosen. Still read,
// so a start saved by an older version of the app is not lost.
const OLD_START_KEY = 'pendel.startPoint'
const RECENT_KEY = 'pendel.recentStops'
const TIMELINE_EXPANDED_KEY = 'pendel.timelineExpanded'
const HOME_KEY = 'pendel.home'
const WORK_KEY = 'pendel.work'
const AUTO_DIRECTION_KEY = 'pendel.autoDirectionByLocation'
const LAST_HIDDEN_KEY = 'pendel.lastHiddenAt'
const LAST_MANUAL_CHANGE_KEY = 'pendel.lastManualRouteChangeAt'

/** How many recently used stops are kept in storage. */
const MAX_RECENT_STORED = 5
/** How many are shown. More are stored, so some are left after hiding the current from/to. */
export const MAX_RECENT_SHOWN = 3

// ---------------------------------------------------------------------------
// Rules for places and routes (no storage involved, so easy to test)
// ---------------------------------------------------------------------------

/** Text to show for a place, e.g. "Oslo S", "Karl Johans gate 1" or "Min posisjon". */
export function placeLabel(place: PlaceChoice): string {
  return place.kind === 'currentLocation' ? 'Min posisjon' : place.name
}

/** Turns a search result into a place that can be saved. */
export function placeFromSearchResult(result: PlaceSearchResult): FixedPlace {
  if (result.kind === 'address') {
    return {
      kind: 'address',
      id: result.id,
      name: result.name,
      latitude: result.latitude,
      longitude: result.longitude,
    }
  }
  return {
    kind: 'stop',
    stopPlaceId: result.id,
    name: result.name,
    latitude: result.latitude,
    longitude: result.longitude,
  }
}

/** True when both are the same stop, or both are "current location". Null never matches. */
export function samePlace(a: PlaceChoice | null, b: PlaceChoice | null): boolean {
  if (a === null || b === null) {
    return false
  }
  if (a.kind === 'stop' && b.kind === 'stop') {
    return a.stopPlaceId === b.stopPlaceId
  }
  if (a.kind === 'address' && b.kind === 'address') {
    return a.id === b.id
  }
  return a.kind === 'currentLocation' && b.kind === 'currentLocation'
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
  if (place.kind === 'address') {
    return { kind: 'coordinates', latitude: place.latitude, longitude: place.longitude }
  }
  const position = await getPosition()
  return { kind: 'coordinates', latitude: position.latitude, longitude: position.longitude }
}

// ---------------------------------------------------------------------------
// Loading and saving. `storage` defaults to the browser's localStorage;
// tests pass an in-memory one instead.
// ---------------------------------------------------------------------------

/**
 * Moves data saved while the app was called "RaskesteVei" ("raskestevei.from",
 * ...) to the current keys ("pendel.from", ...), so the rename doesn't lose
 * anything. Call once, before loading anything. Does nothing if there is no old data.
 * A value already saved under the new key wins over the old one.
 */
export function migrateOldStorageKeys(storage: Storage = localStorage): void {
  // Collect the keys first: removing items while looping over the storage would shift the indexes.
  const oldKeys: string[] = []
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index)
    if (key !== null && key.startsWith(OLD_KEY_PREFIX)) {
      oldKeys.push(key)
    }
  }

  for (const oldKey of oldKeys) {
    const newKey = KEY_PREFIX + oldKey.slice(OLD_KEY_PREFIX.length)
    const value = storage.getItem(oldKey)
    if (value !== null && storage.getItem(newKey) === null) {
      storage.setItem(newKey, value)
    }
    storage.removeItem(oldKey)
  }
}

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

export function loadSavedPlaces(storage: Storage = localStorage): SavedPlaces {
  return {
    home: toFixedPlace(parsePlace(storage.getItem(HOME_KEY))),
    work: toFixedPlace(parsePlace(storage.getItem(WORK_KEY))),
  }
}

export function saveSavedPlaces(places: SavedPlaces, storage: Storage = localStorage): void {
  savePlace(HOME_KEY, places.home, storage)
  savePlace(WORK_KEY, places.work, storage)
}

/** Whether "choose direction from where I am" is on. On by default: only an explicit "false" turns it off. */
export function loadAutoDirectionByLocation(storage: Storage = localStorage): boolean {
  return storage.getItem(AUTO_DIRECTION_KEY) !== 'false'
}

export function saveAutoDirectionByLocation(enabled: boolean, storage: Storage = localStorage): void {
  storage.setItem(AUTO_DIRECTION_KEY, String(enabled))
}

/** When the app was last put away (hidden), or null if never recorded. */
export function loadLastHiddenAt(storage: Storage = localStorage): Date | null {
  return loadDate(LAST_HIDDEN_KEY, storage)
}

export function saveLastHiddenAt(time: Date, storage: Storage = localStorage): void {
  saveDate(LAST_HIDDEN_KEY, time, storage)
}

/** When the user last changed Fra/Til by hand, or null if never. */
export function loadLastManualChangeAt(storage: Storage = localStorage): Date | null {
  return loadDate(LAST_MANUAL_CHANGE_KEY, storage)
}

export function saveLastManualChangeAt(time: Date, storage: Storage = localStorage): void {
  saveDate(LAST_MANUAL_CHANGE_KEY, time, storage)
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

/** Saves a time as milliseconds since 1970 (what Date.getTime() returns), as text. */
function saveDate(key: string, time: Date, storage: Storage): void {
  storage.setItem(key, String(time.getTime()))
}

/** Reads a time saved by saveDate, or null if missing or unreadable. */
function loadDate(key: string, storage: Storage): Date | null {
  const text = storage.getItem(key)
  if (text === null) {
    return null
  }
  const milliseconds = Number(text)
  return Number.isFinite(milliseconds) ? new Date(milliseconds) : null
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

/** Narrows a place to a fixed one: "current location" becomes null. */
function toFixedPlace(place: PlaceChoice | null): FixedPlace | null {
  return place === null || place.kind === 'currentLocation' ? null : place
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
    const stop: StopChoice = { kind: 'stop', stopPlaceId: data.stopPlaceId, name: data.name }
    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
      stop.latitude = data.latitude
      stop.longitude = data.longitude
    }
    return stop
  }
  if (
    data.kind === 'address' &&
    typeof data.id === 'string' &&
    typeof data.name === 'string' &&
    typeof data.latitude === 'number' &&
    typeof data.longitude === 'number'
  ) {
    return {
      kind: 'address',
      id: data.id,
      name: data.name,
      latitude: data.latitude,
      longitude: data.longitude,
    }
  }
  return null
}

/** The "🏠 Hjem" and "💼 Jobb" shortcuts for the places that are set. */
export function savedPlaceShortcuts(places: SavedPlaces): PlaceShortcut[] {
  const shortcuts: PlaceShortcut[] = []
  if (places.home) {
    shortcuts.push({ icon: '🏠', label: 'Hjem', place: places.home })
  }
  if (places.work) {
    shortcuts.push({ icon: '💼', label: 'Jobb', place: places.work })
  }
  return shortcuts
}
