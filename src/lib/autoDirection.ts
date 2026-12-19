// Chooses the direction automatically when the app opens: from whichever of
// home/work the user is at, to the other one. Pure functions only (no storage,
// no GPS), so every rule can be unit-tested. App.svelte gathers the inputs.
import type { Coordinates } from './geolocation'
import { samePlace, type Route, type SavedPlaces, type StopChoice } from './settings'

/** Within this distance of home or work counts as "being there". */
export const NEAR_DISTANCE_METERS = 2000
/** Only choose again after the app has been away at least this long. */
export const MIN_BREAK_MS = 30 * 60_000
/** Leave the route alone for this long after the user changed it by hand. */
export const MANUAL_CHANGE_HOLD_MS = 30 * 60_000 // 30 minutes
/** Without a position: before this hour go home -> work, from it work -> home. */
export const SWITCH_HOUR = 12

/** Why a direction was chosen; shown to the user as a short note. */
export type DirectionReason = 'nearHome' | 'nearWork' | 'morning' | 'afternoon'

export interface DirectionChoice {
  route: Route
  reason: DirectionReason
}

/** Everything shouldChooseDirection needs to know. */
export interface AutoDirectionCheck {
  now: Date
  /** When the app was last put away, or null if never recorded (e.g. first launch). */
  lastHiddenAt: Date | null
  /** When the user last changed Fra/Til by hand, or null if never. */
  lastManualChangeAt: Date | null
  route: Route
  savedPlaces: SavedPlaces
}

/**
 * Whether it is a good moment to choose the direction automatically. All must hold:
 * - home and work are both set;
 * - the app is opening after a break (or for the first time);
 * - the user hasn't changed Fra/Til by hand recently;
 * - the route is home/work (either way round) or not fully chosen yet, so a
 *   different route the user set up on purpose is never replaced.
 */
export function shouldChooseDirection(check: AutoDirectionCheck): boolean {
  const { home, work } = check.savedPlaces
  if (home === null || work === null) {
    return false
  }
  const now = check.now.getTime()
  if (check.lastHiddenAt !== null && now - check.lastHiddenAt.getTime() < MIN_BREAK_MS) {
    return false
  }
  if (check.lastManualChangeAt !== null && now - check.lastManualChangeAt.getTime() < MANUAL_CHANGE_HOLD_MS) {
    return false
  }
  return isHomeWorkRoute(check.route, check.savedPlaces)
}

/**
 * Chooses the direction:
 * 1. With a position: from whichever of home/work is within NEAR_DISTANCE_METERS
 *    (the nearer one if both) to the other.
 * 2. Otherwise by the clock: home -> work before SWITCH_HOUR, work -> home from it.
 *    The clock also decides when the position is far from both, or when home or
 *    work has no coordinates (saved by an older version), so a distance can't
 *    be measured.
 * Null only when home or work is not set.
 */
export function chooseDirection(
  savedPlaces: SavedPlaces,
  now: Date,
  position: Coordinates | null,
): DirectionChoice | null {
  const { home, work } = savedPlaces
  if (home === null || work === null) {
    return null
  }
  const homeToWork: Route = { from: home, to: work }
  const workToHome: Route = { from: work, to: home }

  if (position !== null) {
    const toHome = distanceTo(position, home)
    const toWork = distanceTo(position, work)
    // Use the position only when both distances are known and one is near.
    if (toHome !== null && toWork !== null && Math.min(toHome, toWork) <= NEAR_DISTANCE_METERS) {
      // If near both (they are close together), the nearer one wins.
      if (toHome <= toWork) {
        return { route: homeToWork, reason: 'nearHome' }
      }
      return { route: workToHome, reason: 'nearWork' }
    }
  }

  // Fallback: the clock. getHours() is the hour on the phone's own clock (local time).
  if (now.getHours() < SWITCH_HOUR) {
    return { route: homeToWork, reason: 'morning' }
  }
  return { route: workToHome, reason: 'afternoon' }
}

/** Short Norwegian note explaining an automatic choice. */
export function directionNote(reason: DirectionReason): string {
  switch (reason) {
    case 'nearHome':
      return 'Du er nær hjemme, så turen går til jobb.'
    case 'nearWork':
      return 'Du er nær jobben, så turen går hjem.'
    case 'morning':
      return 'Før kl. 12, så turen går til jobb.'
    case 'afternoon':
      return 'Etter kl. 12, så turen går hjem.'
  }
}

/** True when both routes have the same from and the same to. */
export function sameRoute(a: Route, b: Route): boolean {
  return sameSide(a.from, b.from) && sameSide(a.to, b.to)
}

/**
 * Distance in metres between two points on the earth, along its surface
 * (the "haversine" formula). Accurate to well under 1% at city distances.
 */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const EARTH_RADIUS_METERS = 6_371_000
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRadians(b.latitude - a.latitude)
  const dLon = toRadians(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h))
}

/** True when each side of the route is empty, home or work. */
function isHomeWorkRoute(route: Route, savedPlaces: SavedPlaces): boolean {
  const isEmptyHomeOrWork = (side: Route['from']) =>
    side === null || samePlace(side, savedPlaces.home) || samePlace(side, savedPlaces.work)
  return isEmptyHomeOrWork(route.from) && isEmptyHomeOrWork(route.to)
}

/** Distance from `position` to a saved stop, or null if the stop has no coordinates. */
function distanceTo(position: Coordinates, place: StopChoice): number | null {
  if (place.latitude === undefined || place.longitude === undefined) {
    return null // a stop saved by an older version, before coordinates were stored
  }
  return distanceMeters(position, { latitude: place.latitude, longitude: place.longitude })
}

/** Like samePlace, but two empty sides also count as the same. */
function sameSide(a: Route['from'], b: Route['from']): boolean {
  if (a === null || b === null) {
    return a === b
  }
  return samePlace(a, b)
}
