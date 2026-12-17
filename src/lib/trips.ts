// Logic for presenting trips: which one is "fastest", transfers, mode names.
// Kept out of the components so it can be unit-tested.
import type { Leg, PlaceSearchResult, Trip } from './entur'

/**
 * Sorts trips so the one that gets you there first comes first.
 * Returns a new array; the input is left untouched.
 */
export function sortByArrival(trips: Trip[]): Trip[] {
  // [...trips] copies the array, because sort() changes the array it is called on.
  return [...trips].sort((a, b) => a.expectedArrival.getTime() - b.expectedArrival.getTime())
}

/** Leaves out trips that have already departed (expected departure before `now`). */
export function upcomingTrips(trips: Trip[], now: Date): Trip[] {
  return trips.filter((trip) => trip.expectedDeparture.getTime() >= now.getTime())
}

/** The legs where you actually ride something (walking legs left out). */
export function rideLegs(trip: Trip): Leg[] {
  return trip.legs.filter((leg) => leg.mode !== 'foot')
}

/** Number of changes between vehicles: two rides means one transfer. */
export function transferCount(trip: Trip): number {
  return Math.max(rideLegs(trip).length - 1, 0)
}

/** Whole minutes the trip is delayed at departure (0 if on time or early). */
export function departureDelayMinutes(trip: Trip): number {
  const delayMs = trip.expectedDeparture.getTime() - trip.aimedDeparture.getTime()
  return Math.max(Math.round(delayMs / 60_000), 0)
}

// Norwegian names for Entur's transport modes.
const MODE_LABELS: Record<string, string> = {
  rail: 'Tog',
  bus: 'Buss',
  coach: 'Buss',
  tram: 'Trikk',
  metro: 'T-bane',
  water: 'Båt',
  air: 'Fly',
  foot: 'Gå',
}

/** Norwegian name for a transport mode, e.g. "rail" -> "Tog". */
export function modeLabel(mode: string): string {
  return MODE_LABELS[mode] ?? mode
}

/**
 * Short description under a search result:
 * a stop gives "Lillestrøm · Tog · Buss", an address gives "Adresse · Oslo".
 */
export function describePlace(place: PlaceSearchResult): string {
  const parts: string[] = []
  if (place.kind === 'address') {
    parts.push('Adresse')
  }
  if (place.locality) {
    parts.push(place.locality)
  }
  for (const mode of place.modes) {
    parts.push(modeLabel(mode))
  }
  return parts.join(' · ')
}
