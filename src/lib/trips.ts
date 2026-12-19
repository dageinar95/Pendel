// Logic for presenting trips: their order, transfers, mode names.
// Kept out of the components so it can be unit-tested.
import type { Leg, StopSearchResult, Trip } from './entur'

/**
 * Sorts trips by when the first vehicle leaves (see boardingTime), with real-time
 * delays. Trips leaving at the same time are ordered by arrival, earliest first.
 * Returns a new array; the input is left untouched.
 */
export function sortByDeparture(trips: Trip[]): Trip[] {
  // [...trips] copies the array, because sort() changes the array it is called on.
  // The compare function returns a negative number when a comes before b.
  return [...trips].sort((a, b) => {
    const byDeparture = boardingTime(a).getTime() - boardingTime(b).getTime()
    if (byDeparture !== 0) {
      return byDeparture
    }
    return a.expectedArrival.getTime() - b.expectedArrival.getTime()
  })
}

/** Leaves out trips whose first vehicle has already left (see boardingTime). */
export function upcomingTrips(trips: Trip[], now: Date): Trip[] {
  return trips.filter((trip) => boardingTime(trip).getTime() >= now.getTime())
}

/** The legs where you actually ride something (walking legs left out). */
export function rideLegs(trip: Trip): Leg[] {
  return trip.legs.filter((leg) => leg.mode !== 'foot')
}

/**
 * When the first vehicle (train, bus, ...) leaves, with real-time delays.
 * This is what "om X min" counts down to. It differs from the trip's own
 * departure when the trip starts with a walk, e.g. from Oslo S over to the bus
 * terminal: the trip "starts" when you start walking, but the bus is what you
 * must catch. A trip with no ride at all (walk only) gives its own departure.
 */
export function boardingTime(trip: Trip): Date {
  const firstRide = rideLegs(trip)[0]
  return firstRide ? firstRide.expectedDeparture : trip.expectedDeparture
}

/** Number of changes between vehicles: two rides means one transfer. */
export function transferCount(trip: Trip): number {
  return Math.max(rideLegs(trip).length - 1, 0)
}

/** The timetable's departure for the first vehicle, without delays (see boardingTime). */
export function aimedBoardingTime(trip: Trip): Date {
  const firstRide = rideLegs(trip)[0]
  return firstRide ? firstRide.aimedDeparture : trip.aimedDeparture
}

/**
 * Minutes the first vehicle is delayed, as the clock on screen shows it (0 if on
 * time or early). The seconds are dropped from both times before comparing,
 * like the clock does, so "+X" always matches the orange digits: 19:04:00 ->
 * 19:04:40 is still 19:04 (no delay shown), 19:04:00 -> 19:05:10 is +1.
 */
export function departureDelayMinutes(trip: Trip): number {
  const delay = wholeMinutes(boardingTime(trip)) - wholeMinutes(aimedBoardingTime(trip))
  return Math.max(delay, 0)
}

/** Minutes since 1970, with the seconds dropped (12:04:40 counts as 12:04). */
function wholeMinutes(time: Date): number {
  return Math.floor(time.getTime() / 60_000)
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

/** Short description under a search result, e.g. "Lillestrøm · Tog · Buss". */
export function describeStop(stop: StopSearchResult): string {
  const parts: string[] = []
  if (stop.locality) {
    parts.push(stop.locality)
  }
  for (const mode of stop.modes) {
    parts.push(modeLabel(mode))
  }
  return parts.join(' · ')
}
