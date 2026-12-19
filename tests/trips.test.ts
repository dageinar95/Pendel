import { describe, expect, it } from 'vitest'
import type { Leg, Trip } from '../src/lib/entur'
import {
  aimedBoardingTime,
  boardingTime,
  departureDelayMinutes,
  describeStop,
  modeLabel,
  rideLegs,
  sortByDeparture,
  transferCount,
  upcomingTrips,
} from '../src/lib/trips'

/** Builds a leg with sensible defaults; pass only the fields a test cares about. */
function leg(overrides: Partial<Leg>): Leg {
  const time = new Date('2026-12-17T12:00:00Z')
  return {
    mode: 'rail',
    lineCode: 'RE11',
    lineName: null,
    fromName: 'A',
    toName: 'B',
    platform: null,
    toPlatform: null,
    distanceMeters: 0,
    aimedDeparture: time,
    expectedDeparture: time,
    aimedArrival: time,
    expectedArrival: time,
    realtime: false,
    // "...overrides" copies the given fields over the defaults above.
    ...overrides,
  }
}

/** A UTC time on the test day, e.g. utc('12:05'). */
function utc(clock: string): Date {
  return new Date(`2026-12-17T${clock}:00Z`)
}

/**
 * Builds a trip departing and arriving at the given UTC clock times ("HH:mm").
 * Without `legs`, it is one train ride covering the whole trip.
 */
function trip(departs: string, arrives: string, legs?: Leg[]): Trip {
  const departure = utc(departs)
  const arrival = utc(arrives)
  return {
    aimedDeparture: departure,
    expectedDeparture: departure,
    aimedArrival: arrival,
    expectedArrival: arrival,
    // `??` uses the right side when `legs` was left out.
    legs: legs ?? [
      leg({ aimedDeparture: departure, expectedDeparture: departure, expectedArrival: arrival }),
    ],
  }
}

describe('sortByDeparture', () => {
  it('puts the earliest departure first, even if it arrives later', () => {
    const slowEarly = trip('12:00', '12:50')
    const fastLater = trip('12:10', '12:40')
    expect(sortByDeparture([fastLater, slowEarly])).toEqual([slowEarly, fastLater])
  })

  it('goes by the first vehicle, not a walk before it', () => {
    // Starts walking at 12:00, but the bus only leaves at 12:15.
    const walkFirst = trip('12:00', '12:40', [
      leg({ mode: 'foot', expectedDeparture: utc('12:00') }),
      leg({ mode: 'bus', expectedDeparture: utc('12:15') }),
    ])
    const trainAt1210 = trip('12:10', '12:45')
    expect(sortByDeparture([walkFirst, trainAt1210])).toEqual([trainAt1210, walkFirst])
  })

  it('puts the earlier arrival first when two leave at the same time', () => {
    const slow = trip('12:00', '12:50')
    const fast = trip('12:00', '12:40')
    expect(sortByDeparture([slow, fast])).toEqual([fast, slow])
  })

  it('does not change the input array', () => {
    const trips = [trip('12:10', '12:40'), trip('12:00', '12:50')]
    const copy = [...trips]
    sortByDeparture(trips)
    expect(trips).toEqual(copy)
  })
})

describe('upcomingTrips', () => {
  it('drops trips that have already left', () => {
    const left = trip('11:55', '12:30')
    const leavingNow = trip('12:00', '12:30')
    const later = trip('12:10', '12:40')
    const now = new Date('2026-12-17T12:00:00Z')
    expect(upcomingTrips([left, leavingNow, later], now)).toEqual([leavingNow, later])
  })
})

describe('rideLegs and transferCount', () => {
  const twoTrains = trip('12:00', '13:00', [
    leg({ mode: 'foot' }),
    leg({ lineCode: 'R13' }),
    leg({ mode: 'foot' }),
    leg({ lineCode: 'L1' }),
  ])

  it('leaves out walking legs', () => {
    expect(rideLegs(twoTrains).map((l) => l.lineCode)).toEqual(['R13', 'L1'])
  })

  it('counts one transfer between two rides', () => {
    expect(transferCount(twoTrains)).toBe(1)
  })

  it('counts no transfers for a direct ride or a walk-only trip', () => {
    expect(transferCount(trip('12:00', '12:30'))).toBe(0)
    expect(transferCount(trip('12:00', '12:30', [leg({ mode: 'foot' })]))).toBe(0)
  })
})

describe('boardingTime', () => {
  it('is the departure of the first ride', () => {
    expect(boardingTime(trip('12:00', '12:30'))).toEqual(utc('12:00'))
  })

  it('skips a walk at the start, e.g. from the station over to the bus terminal', () => {
    const walkThenBus = trip('12:00', '12:30', [
      leg({ mode: 'foot', expectedDeparture: utc('12:00') }),
      leg({ mode: 'bus', expectedDeparture: utc('12:06') }),
    ])
    expect(boardingTime(walkThenBus)).toEqual(utc('12:06'))
  })

  it("is the trip's own departure for a walk-only trip", () => {
    const walkOnly = trip('12:00', '12:20', [leg({ mode: 'foot', expectedDeparture: utc('12:00') })])
    expect(boardingTime(walkOnly)).toEqual(utc('12:00'))
  })
})

describe('aimedBoardingTime', () => {
  it('is the scheduled departure of the first ride, skipping a walk at the start', () => {
    const walkThenLateBus = trip('12:00', '12:30', [
      leg({ mode: 'foot', aimedDeparture: utc('12:00') }),
      leg({ mode: 'bus', aimedDeparture: utc('12:05'), expectedDeparture: utc('12:07') }),
    ])
    expect(aimedBoardingTime(walkThenLateBus)).toEqual(utc('12:05'))
  })
})

describe('upcomingTrips and boarding', () => {
  it('keeps a trip whose walk has started but whose bus has not left yet', () => {
    const walkThenBus = trip('12:00', '12:30', [
      leg({ mode: 'foot', expectedDeparture: utc('12:00') }),
      leg({ mode: 'bus', expectedDeparture: utc('12:06') }),
    ])
    expect(upcomingTrips([walkThenBus], utc('12:03'))).toHaveLength(1)
    expect(upcomingTrips([walkThenBus], utc('12:07'))).toHaveLength(0)
  })
})

describe('departureDelayMinutes', () => {
  it('returns the delay of the first ride in whole minutes', () => {
    const delayed = trip('12:00', '12:30', [
      leg({ aimedDeparture: utc('12:00'), expectedDeparture: utc('12:03') }),
    ])
    expect(departureDelayMinutes(delayed)).toBe(3)
  })

  it('returns 0 when the ride is early', () => {
    const early = trip('12:00', '12:30', [
      leg({ aimedDeparture: utc('12:00'), expectedDeparture: utc('11:59') }),
    ])
    expect(departureDelayMinutes(early)).toBe(0)
  })

  it('ignores a delay of less than a minute that does not change the shown time', () => {
    const slightlyLate = trip('12:00', '12:30', [
      leg({ aimedDeparture: utc('12:00'), expectedDeparture: new Date('2026-12-17T12:00:40Z') }),
    ])
    expect(departureDelayMinutes(slightlyLate)).toBe(0)
  })

  it('counts the minutes as shown on the clock, not rounded', () => {
    // 12:00:00 -> 12:01:10: the clock shows 12:01, so +1 (rounding would also give 1)
    const oneMinute = trip('12:00', '12:30', [
      leg({ aimedDeparture: utc('12:00'), expectedDeparture: new Date('2026-12-17T12:01:10Z') }),
    ])
    expect(departureDelayMinutes(oneMinute)).toBe(1)
    // 12:00:00 -> 12:02:50: the clock shows 12:02, so +2 (rounding would give 3)
    const almostThree = trip('12:00', '12:30', [
      leg({ aimedDeparture: utc('12:00'), expectedDeparture: new Date('2026-12-17T12:02:50Z') }),
    ])
    expect(departureDelayMinutes(almostThree)).toBe(2)
  })

  it('ignores a walk at the start', () => {
    const walkThenLateBus = trip('12:00', '12:30', [
      leg({ mode: 'foot', aimedDeparture: utc('12:00'), expectedDeparture: utc('12:00') }),
      leg({ mode: 'bus', aimedDeparture: utc('12:05'), expectedDeparture: utc('12:07') }),
    ])
    expect(departureDelayMinutes(walkThenLateBus)).toBe(2)
  })
})

describe('modeLabel', () => {
  it('translates known modes and passes unknown ones through', () => {
    expect(modeLabel('rail')).toBe('Tog')
    expect(modeLabel('metro')).toBe('T-bane')
    expect(modeLabel('cableway')).toBe('cableway')
  })
})

describe('describeStop', () => {
  const base = { id: 'x', name: 'n', latitude: 0, longitude: 0 }

  it('lists the town and the transport modes of a stop', () => {
    const stop = { ...base, locality: 'Oslo', modes: ['metro', 'tram', 'bus'] }
    expect(describeStop(stop)).toBe('Oslo · T-bane · Trikk · Buss')
  })

  it('leaves out a missing town', () => {
    const stop = { ...base, locality: null, modes: ['bus'] }
    expect(describeStop(stop)).toBe('Buss')
  })
})
