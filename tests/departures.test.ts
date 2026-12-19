import { describe, expect, it } from 'vitest'
import type { Leg, Trip } from '../src/lib/entur'
import {
  addMinutes,
  applyRefresh,
  LOAD_MORE_WHEN_LEFT,
  mergeTrips,
  PAGE_MINUTES,
  refreshWindowMinutes,
  selectedIndexFor,
  shouldLoadMore,
  shouldResetSelection,
  tripKey,
} from '../src/lib/departures'

/** A UTC time on the test day, e.g. utc('12:05'). */
function utc(clock: string): Date {
  return new Date(`2026-12-17T${clock}:00Z`)
}

/**
 * A one-train trip: scheduled to leave at `departs`, arriving 20 minutes later.
 * `delayMinutes` shifts the expected times, as real-time data would.
 */
function train(departs: string, line = 'R13', delayMinutes = 0): Trip {
  const aimed = utc(departs)
  const expected = addMinutes(aimed, delayMinutes)
  const leg: Leg = {
    mode: 'rail',
    lineCode: line,
    lineName: null,
    fromName: 'Lillestrøm stasjon',
    toName: 'Oslo S',
    platform: null,
    toPlatform: null,
    distanceMeters: 0,
    aimedDeparture: aimed,
    expectedDeparture: expected,
    aimedArrival: addMinutes(aimed, 20),
    expectedArrival: addMinutes(expected, 20),
    realtime: delayMinutes > 0,
  }
  return {
    aimedDeparture: aimed,
    expectedDeparture: expected,
    aimedArrival: leg.aimedArrival,
    expectedArrival: leg.expectedArrival,
    legs: [leg],
  }
}

describe('tripKey', () => {
  it('stays the same when the trip gets delayed', () => {
    expect(tripKey(train('12:06', 'R13', 4))).toBe(tripKey(train('12:06', 'R13')))
  })

  it('differs for another departure or another line', () => {
    expect(tripKey(train('12:16'))).not.toBe(tripKey(train('12:06')))
    expect(tripKey(train('12:06', 'RE10'))).not.toBe(tripKey(train('12:06', 'R13')))
  })
})

describe('mergeTrips', () => {
  it('adds a new page after the trips already loaded, earliest departure first', () => {
    const merged = mergeTrips([train('12:06'), train('12:16')], [train('13:06'), train('12:56')])
    expect(merged.map((trip) => trip.aimedDeparture)).toEqual([utc('12:06'), utc('12:16'), utc('12:56'), utc('13:06')])
  })

  it('keeps one copy of a trip that is in both, with the newer real-time data', () => {
    const merged = mergeTrips([train('12:06')], [train('12:06', 'R13', 3)])
    expect(merged).toHaveLength(1)
    expect(merged[0].expectedDeparture).toEqual(utc('12:09'))
  })
})

describe('shouldResetSelection', () => {
  it('keeps the place in the list after a short break', () => {
    expect(shouldResetSelection(utc('12:29'), utc('12:00'))).toBe(false)
  })

  it('goes back to the first departure after 30 minutes or more', () => {
    expect(shouldResetSelection(utc('12:30'), utc('12:00'))).toBe(true)
  })

  it('goes back to the first departure when the break is unknown', () => {
    expect(shouldResetSelection(utc('12:00'), null)).toBe(true)
  })
})

describe('applyRefresh', () => {
  it('replaces the refreshed time, so departed or cancelled trips disappear', () => {
    const existing = [train('12:06'), train('12:16'), train('12:26')]
    const fresh = [train('12:16'), train('12:26')] // 12:06 is gone
    const result = applyRefresh(existing, fresh, utc('13:00'))
    expect(result.map((trip) => trip.aimedDeparture)).toEqual([utc('12:16'), utc('12:26')])
  })

  it('keeps trips after the refreshed time, e.g. a page loaded meanwhile', () => {
    const existing = [train('12:06'), train('13:06')]
    const result = applyRefresh(existing, [train('12:06')], utc('13:00'))
    expect(result.map((trip) => trip.aimedDeparture)).toEqual([utc('12:06'), utc('13:06')])
  })
})

describe('selectedIndexFor', () => {
  const trips = [train('12:06'), train('12:16'), train('12:26')]

  it('finds the selected trip', () => {
    expect(selectedIndexFor(trips, tripKey(train('12:16')))).toBe(1)
  })

  it('finds it again after a delay changed its times', () => {
    const delayed = [train('12:06'), train('12:16', 'R13', 5), train('12:26')]
    expect(selectedIndexFor(delayed, tripKey(train('12:16')))).toBe(1)
  })

  it('falls back to the first trip when nothing is selected or the trip is gone', () => {
    expect(selectedIndexFor(trips, null)).toBe(0)
    expect(selectedIndexFor(trips, tripKey(train('11:56')))).toBe(0)
  })
})

describe('shouldLoadMore', () => {
  it(`loads more when ${LOAD_MORE_WHEN_LEFT} or fewer departures are left after the selected one`, () => {
    expect(shouldLoadMore(0, 20)).toBe(false)
    expect(shouldLoadMore(20 - 1 - LOAD_MORE_WHEN_LEFT, 20)).toBe(true)
    expect(shouldLoadMore(20 - 2 - LOAD_MORE_WHEN_LEFT, 20)).toBe(false)
  })

  it('loads more when the list is short or empty', () => {
    expect(shouldLoadMore(0, 3)).toBe(true)
    expect(shouldLoadMore(0, 0)).toBe(true)
  })
})

describe('refreshWindowMinutes', () => {
  it('is one page before anything is loaded', () => {
    expect(refreshWindowMinutes(utc('12:00'), null)).toBe(PAGE_MINUTES)
  })

  it('covers everything loaded so far, rounded up to whole minutes', () => {
    const now = new Date('2026-12-17T12:00:30Z')
    expect(refreshWindowMinutes(now, utc('15:00'))).toBe(180) // 179.5 rounded up
  })

  it('is never shorter than one page', () => {
    expect(refreshWindowMinutes(utc('12:50'), utc('13:00'))).toBe(PAGE_MINUTES)
  })
})
