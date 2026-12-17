import { describe, expect, it } from 'vitest'
import type { Leg, Trip } from '../src/lib/entur'
import {
  departureDelayMinutes,
  describePlace,
  modeLabel,
  rideLegs,
  sortByArrival,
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
    expectedArrival: time,
    realtime: false,
    // "...overrides" copies the given fields over the defaults above.
    ...overrides,
  }
}

/** Builds a trip departing and arriving at the given UTC clock times ("HH:mm"). */
function trip(departs: string, arrives: string, legs: Leg[] = [leg({})]): Trip {
  const departure = new Date(`2026-12-17T${departs}:00Z`)
  const arrival = new Date(`2026-12-17T${arrives}:00Z`)
  return {
    aimedDeparture: departure,
    expectedDeparture: departure,
    aimedArrival: arrival,
    expectedArrival: arrival,
    legs,
  }
}

describe('sortByArrival', () => {
  it('puts the earliest arrival first, even if it leaves later', () => {
    const slowEarly = trip('12:00', '12:50')
    const fastLater = trip('12:10', '12:40')
    expect(sortByArrival([slowEarly, fastLater])).toEqual([fastLater, slowEarly])
  })

  it('does not change the input array', () => {
    const trips = [trip('12:00', '12:50'), trip('12:10', '12:40')]
    const copy = [...trips]
    sortByArrival(trips)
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

describe('departureDelayMinutes', () => {
  it('returns the delay in whole minutes', () => {
    const delayed = trip('12:00', '12:30')
    delayed.expectedDeparture = new Date('2026-12-17T12:03:00Z')
    expect(departureDelayMinutes(delayed)).toBe(3)
  })

  it('returns 0 when the trip is early', () => {
    const early = trip('12:00', '12:30')
    early.expectedDeparture = new Date('2026-12-17T11:59:00Z')
    expect(departureDelayMinutes(early)).toBe(0)
  })
})

describe('modeLabel', () => {
  it('translates known modes and passes unknown ones through', () => {
    expect(modeLabel('rail')).toBe('Tog')
    expect(modeLabel('metro')).toBe('T-bane')
    expect(modeLabel('cableway')).toBe('cableway')
  })
})

describe('describePlace', () => {
  const base = { id: 'x', name: 'n', latitude: 0, longitude: 0 }

  it('lists the town and the transport modes of a stop', () => {
    const stop = { ...base, kind: 'stop' as const, locality: 'Oslo', modes: ['metro', 'tram', 'bus'] }
    expect(describePlace(stop)).toBe('Oslo · T-bane · Trikk · Buss')
  })

  it('leaves out a missing town', () => {
    const stop = { ...base, kind: 'stop' as const, locality: null, modes: ['bus'] }
    expect(describePlace(stop)).toBe('Buss')
  })

  it('marks addresses as such', () => {
    const address = { ...base, kind: 'address' as const, locality: 'Oslo', modes: [] }
    expect(describePlace(address)).toBe('Adresse · Oslo')
  })
})
