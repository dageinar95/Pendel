// Rules for the scrollable list of departures: one is selected and shown as the
// main card, and more are loaded an hour at a time as the user scrolls towards
// the end. Kept out of the components so it can be unit-tested.
import { MIN_BREAK_MS } from './autoDirection'
import type { Trip } from './entur'
import { boardingTime, rideLegs, sortByDeparture } from './trips'

/** Each page loads the departures within this many minutes. */
export const PAGE_MINUTES = 60
/** Most trips Entur may return for one page (a busy metro line runs about 30 an hour). */
export const TRIPS_PER_PAGE = 50
/** Load the next page when no more than this many departures are left after the selected one. */
export const LOAD_MORE_WHEN_LEFT = 6
/** Stop after this many empty pages in a row (e.g. no trains at night), so loading always ends. */
export const MAX_EMPTY_PAGES_IN_A_ROW = 6

/**
 * A name for a trip that stays the same when its real-time data is refreshed:
 * the scheduled departure of the first ride, plus the lines used. Used to keep
 * the same departure selected after a refresh.
 */
export function tripKey(trip: Trip): string {
  const firstRide = rideLegs(trip)[0]
  const aimed = firstRide ? firstRide.aimedDeparture : trip.aimedDeparture
  const lines = rideLegs(trip).map((leg) => leg.lineCode ?? leg.mode)
  return `${aimed.toISOString()} ${lines.join('-')}`
}

/**
 * Adds newly loaded trips to the list. A trip that is in both (same tripKey) is
 * taken from `incoming`, which has the newer real-time data. The result is
 * sorted so the earliest departure comes first, like the rest of the app.
 */
export function mergeTrips(existing: Trip[], incoming: Trip[]): Trip[] {
  const byKey = new Map<string, Trip>()
  for (const trip of existing) {
    byKey.set(tripKey(trip), trip)
  }
  for (const trip of incoming) {
    byKey.set(tripKey(trip), trip) // replaces an older copy of the same trip
  }
  return sortByDeparture([...byKey.values()])
}

/**
 * Applies a refresh that covered departures up to `refreshedUntil`. Trips in
 * that time come only from `fresh` (so cancelled or departed ones disappear);
 * trips after it are kept from `existing`, e.g. a page loaded while the
 * refresh was on its way.
 */
export function applyRefresh(existing: Trip[], fresh: Trip[], refreshedUntil: Date): Trip[] {
  const laterTrips = existing.filter(
    (trip) => boardingTime(trip).getTime() >= refreshedUntil.getTime(),
  )
  return mergeTrips(laterTrips, fresh)
}

/**
 * Where the selected trip is in the list. Falls back to the first trip when
 * nothing is selected or the selected trip is gone (e.g. it has departed).
 */
export function selectedIndexFor(trips: Trip[], selectedKey: string | null): number {
  if (selectedKey === null) {
    return 0
  }
  const index = trips.findIndex((trip) => tripKey(trip) === selectedKey)
  return index === -1 ? 0 : index
}

/**
 * Whether returning to the app should go back to the first departure: yes after
 * a break of at least MIN_BREAK_MS (the same break that may change direction),
 * or when we don't know when the app was put away. After a short break the
 * user keeps their place in the list.
 */
export function shouldResetSelection(now: Date, lastHiddenAt: Date | null): boolean {
  if (lastHiddenAt === null) {
    return true
  }
  return now.getTime() - lastHiddenAt.getTime() >= MIN_BREAK_MS
}

/** True when the user is close enough to the end of the list that the next page should load. */
export function shouldLoadMore(selectedIndex: number, tripCount: number): boolean {
  const left = tripCount - 1 - selectedIndex
  return left <= LOAD_MORE_WHEN_LEFT
}

/**
 * How many minutes a refresh must search to cover everything loaded so far:
 * from now until `loadedUntil`, rounded up, and at least one page.
 */
export function refreshWindowMinutes(now: Date, loadedUntil: Date | null): number {
  if (loadedUntil === null) {
    return PAGE_MINUTES
  }
  const minutes = Math.ceil((loadedUntil.getTime() - now.getTime()) / 60_000)
  return Math.max(minutes, PAGE_MINUTES)
}

/** Adds minutes to a time, e.g. the end of the next page. */
export function addMinutes(time: Date, minutes: number): Date {
  return new Date(time.getTime() + minutes * 60_000)
}
