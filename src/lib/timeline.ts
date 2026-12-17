// Turns a trip into a timeline for the main card: places, with the walks and
// rides between them. For example:
//   14:26 Min posisjon
//         Gå 1,9 km · 27 min
//   14:53 Rognebærlia
//         Buss 81 · 4 min
//   15:06 Myrvoll stasjon, spor 2   (overgangstid 9 min)
//         Tog L2 · 23 min
//   15:29 Oslo S
import type { Leg, Trip } from './entur'

/** A place on the timeline: the start, a stop where you get on or off, or the destination. */
export interface TimelinePlace {
  kind: 'place'
  name: string
  /** When you leave this place (for the destination: when you arrive), including delays. */
  time: Date
  /** The same as `time`, but as scheduled. Compared with `time` to colour delays. */
  aimedTime: Date
  /** When you get here (for the start: when you leave). */
  arrivedAt: Date
  platform: string | null
  /** Minutes from getting here until the next leg leaves: waiting, or walking within a station. */
  waitMinutes: number
}

/** A walk between two places. */
export interface TimelineWalk {
  kind: 'walk'
  distanceMeters: number
  durationMinutes: number
}

/** A ride on a bus, train, tram, etc. */
export interface TimelineRide {
  kind: 'ride'
  mode: string
  lineCode: string | null
  lineName: string | null
  durationMinutes: number
}

/** One row on the timeline. Places and steps alternate, starting and ending with a place. */
export type TimelineEntry = TimelinePlace | TimelineWalk | TimelineRide

/**
 * Builds the timeline for a trip.
 * `startName` replaces the name of the very first place, because Entur calls a
 * start from GPS coordinates just "Origin". `endName`, if given, likewise replaces
 * the destination's name ("Destination" for GPS coordinates).
 * Stops that belong to the same station are merged into one place, see mergeSameStation.
 */
export function buildTimeline(trip: Trip, startName: string, endName?: string): TimelineEntry[] {
  const legs = trip.legs
  if (legs.length === 0) {
    return []
  }

  const entries: TimelineEntry[] = []
  const first = legs[0]
  entries.push({
    kind: 'place',
    name: startName,
    time: first.expectedDeparture,
    aimedTime: first.aimedDeparture,
    arrivedAt: first.expectedDeparture,
    platform: first.platform,
    waitMinutes: 0,
  })

  // For each leg: the step itself, then the place it ends at.
  legs.forEach((leg, index) => {
    entries.push(stepFor(leg))

    // `next` is undefined after the last leg: `legs[index + 1]` is past the end.
    const next: Leg | undefined = legs[index + 1]
    if (next) {
      entries.push({
        kind: 'place',
        name: leg.toName,
        time: next.expectedDeparture, // show when you leave, which is what you need to catch
        aimedTime: next.aimedDeparture,
        arrivedAt: leg.expectedArrival,
        platform: next.platform ?? leg.toPlatform,
        waitMinutes: minutesBetween(leg.expectedArrival, next.expectedDeparture),
      })
    } else {
      entries.push({
        kind: 'place',
        name: endName ?? leg.toName, // `??` uses Entur's name when endName is not given
        time: leg.expectedArrival,
        aimedTime: leg.aimedArrival,
        arrivedAt: leg.expectedArrival,
        platform: leg.toPlatform,
        waitMinutes: 0,
      })
    }
  })

  return mergeSameStation(entries)
}

/**
 * Key that says which station a stop belongs to: the name up to and including
 * the word "stasjon", in lower case. Stops with the same key count as one station.
 *   "Ski stasjon"               -> "ski stasjon"
 *   "Ski stasjon jernbaneveien" -> "ski stasjon"
 *   "Oslo S"                    -> "oslo s"   (no "stasjon": the whole name)
 */
export function stationKey(name: string): string {
  const lower = name.toLowerCase()
  // The regular expression reads: from the start (^), the shortest text (.*?)
  // followed by the whole word "stasjon" (\b = word boundary, so "Skistasjon" doesn't count).
  const match = lower.match(/^(.*?\bstasjon)\b/)
  return match ? match[1] : lower
}

/**
 * Merges "place, walk, place" into one place when both places belong to the
 * same station (same stationKey), e.g. "Ski stasjon" and "Ski stasjon jernbaneveien",
 * or two platforms of "Myrvoll stasjon". The walk between them disappears; its
 * time is counted in the merged place's waitMinutes instead.
 */
export function mergeSameStation(entries: TimelineEntry[]): TimelineEntry[] {
  const result: TimelineEntry[] = []

  entries.forEach((entry, index) => {
    // Look at the last two entries already added: are they "place, walk"?
    const walk = result[result.length - 1]
    const before = result[result.length - 2]
    const canMerge =
      entry.kind === 'place' &&
      walk?.kind === 'walk' &&
      before?.kind === 'place' &&
      stationKey(before.name) === stationKey(entry.name)

    if (canMerge) {
      result.pop() // remove the walk
      result.pop() // remove the first place; the merged place replaces it
      const isDestination = index === entries.length - 1
      result.push(mergePlaces(before, entry, isDestination))
    } else {
      result.push(entry)
    }
  })

  return result
}

/** One place standing for both `first` and `second`, which are the same station. */
function mergePlaces(
  first: TimelinePlace,
  second: TimelinePlace,
  isDestination: boolean,
): TimelinePlace {
  // The shorter name is the station itself: "Ski stasjon" rather than "Ski stasjon jernbaneveien".
  const name = first.name.length <= second.name.length ? first.name : second.name
  return {
    kind: 'place',
    name,
    time: second.time, // when you leave from the merged place
    aimedTime: second.aimedTime,
    arrivedAt: first.arrivedAt, // when you first got to the station
    platform: second.platform ?? first.platform, // the platform you leave from matters most
    // At the destination there is no next leg, so no transfer time.
    waitMinutes: isDestination ? 0 : minutesBetween(first.arrivedAt, second.time),
  }
}

/** Formats a distance for walking: "60 m", "280 m", "1,9 km". */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    // Round to 10 m: GPS-based walking distances are not more precise than that.
    return `${Math.max(Math.round(meters / 10) * 10, 10)} m`
  }
  // One decimal, with a Norwegian decimal comma.
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`
}

function stepFor(leg: Leg): TimelineWalk | TimelineRide {
  const durationMinutes = Math.max(minutesBetween(leg.expectedDeparture, leg.expectedArrival), 1)
  if (leg.mode === 'foot') {
    return { kind: 'walk', distanceMeters: leg.distanceMeters, durationMinutes }
  }
  return {
    kind: 'ride',
    mode: leg.mode,
    lineCode: leg.lineCode,
    lineName: leg.lineName,
    durationMinutes,
  }
}

/** Whole minutes from `from` to `to`, rounded; never negative. */
function minutesBetween(from: Date, to: Date): number {
  return Math.max(Math.round((to.getTime() - from.getTime()) / 60_000), 0)
}

/**
 * Word for the platform at the place with this index: "Spor" for trains,
 * "Plattform" otherwise. Uses the ride leaving from the place, or for the
 * destination the ride arriving there.
 */
export function platformWord(entries: TimelineEntry[], placeIndex: number): string {
  const after = entries[placeIndex + 1]
  const before = entries[placeIndex - 1]
  // `?.` gives undefined instead of failing when there is no entry (start or end of the list).
  if (after?.kind === 'ride') {
    return after.mode === 'rail' ? 'Spor' : 'Plattform'
  }
  if (before?.kind === 'ride') {
    return before.mode === 'rail' ? 'Spor' : 'Plattform'
  }
  return 'Plattform'
}

/** One item on the collapsed, one-line route: a place name, a walk, or a ride. */
export type CompactRouteItem =
  | { kind: 'place'; name: string }
  | { kind: 'walk' }
  | { kind: 'ride'; mode: string; lineCode: string | null }

/**
 * Shortens a timeline to the one-line form, e.g.
 * "🚶 → Rognebærlia → Buss 81 → Myrvoll stasjon → Tog L2 → Oslo S".
 * The start is left out (the user knows where they are), as are times,
 * platforms and distances.
 */
export function buildCompactRoute(entries: TimelineEntry[]): CompactRouteItem[] {
  const items: CompactRouteItem[] = []

  // slice(1) skips the first entry: the starting place.
  for (const entry of entries.slice(1)) {
    if (entry.kind === 'place') {
      items.push({ kind: 'place', name: entry.name })
    } else if (entry.kind === 'walk') {
      items.push({ kind: 'walk' })
    } else {
      items.push({ kind: 'ride', mode: entry.mode, lineCode: entry.lineCode })
    }
  }

  return items
}
