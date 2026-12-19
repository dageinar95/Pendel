import { describe, expect, it } from 'vitest'
import {
  chooseDirection,
  directionNote,
  distanceMeters,
  MANUAL_CHANGE_HOLD_MS,
  MIN_BREAK_MS,
  sameRoute,
  shouldChooseDirection,
  type AutoDirectionCheck,
} from '../src/lib/autoDirection'
import type { SavedPlaces, StopChoice } from '../src/lib/settings'

// Home is Oslo S, work is Lillestrøm stasjon: about 18 km apart.
// A stop's coordinates are optional in StopChoice, so the positions are kept separately too.
const HOME_POSITION = { latitude: 59.911378, longitude: 10.749404 }
const HOME: StopChoice = {
  kind: 'stop',
  stopPlaceId: 'NSR:StopPlace:337',
  name: 'Oslo S',
  ...HOME_POSITION,
}
const WORK_POSITION = { latitude: 59.952915, longitude: 11.045364 }
const WORK: StopChoice = {
  kind: 'stop',
  stopPlaceId: 'NSR:StopPlace:62339',
  name: 'Lillestrøm stasjon',
  ...WORK_POSITION,
}
const SAVED: SavedPlaces = { home: HOME, work: WORK }
const OTHER_STOP: StopChoice = { kind: 'stop', stopPlaceId: 'NSR:StopPlace:1', name: 'Ski stasjon' }

/** A local time on the test day, e.g. at(8, 30). */
function at(hour: number, minute = 0): Date {
  return new Date(2026, 11, 17, hour, minute) // months count from 0, so 11 = December
}

/** A point `meters` north of a place (1 degree of latitude is about 111 km). */
function northOf(place: { latitude: number; longitude: number }, meters: number) {
  return { latitude: place.latitude + meters / 111_000, longitude: place.longitude }
}

describe('distanceMeters', () => {
  it('is zero for the same point', () => {
    expect(distanceMeters(HOME_POSITION, HOME_POSITION)).toBe(0)
  })

  it('matches the known distance from Oslo S to Lillestrøm (about 18 km)', () => {
    const meters = distanceMeters(HOME_POSITION, WORK_POSITION)
    expect(meters).toBeGreaterThan(17_000)
    expect(meters).toBeLessThan(19_000)
  })

  it('measures one kilometre north as about 1000 m', () => {
    expect(distanceMeters(HOME_POSITION, northOf(HOME_POSITION, 1000))).toBeCloseTo(1000, -1) // within 10 m
  })
})

describe('chooseDirection with a position', () => {
  it('goes from home to work when within 2 km of home', () => {
    const choice = chooseDirection(SAVED, at(17), northOf(HOME_POSITION, 1500))
    expect(choice).toEqual({ route: { from: HOME, to: WORK }, reason: 'nearHome' })
  })

  it('goes from work to home when within 2 km of work, even in the morning', () => {
    const choice = chooseDirection(SAVED, at(8), northOf(WORK_POSITION, 300))
    expect(choice).toEqual({ route: { from: WORK, to: HOME }, reason: 'nearWork' })
  })

  it('falls back to the clock when more than 2 km from both', () => {
    expect(chooseDirection(SAVED, at(8), northOf(HOME_POSITION, 2500))?.reason).toBe('morning')
    expect(chooseDirection(SAVED, at(17), northOf(HOME_POSITION, 2500))?.reason).toBe('afternoon')
  })

  it('picks the nearer one when near both', () => {
    const closeTogether: SavedPlaces = { home: HOME, work: { ...WORK, ...northOf(HOME_POSITION, 1000) } }
    const nearerWork = northOf(HOME_POSITION, 900) // 900 m from home, 100 m from work
    expect(chooseDirection(closeTogether, at(8), nearerWork)?.reason).toBe('nearWork')
  })

  it('falls back to the clock when a saved stop has no coordinates', () => {
    const oldWork: StopChoice = { kind: 'stop', stopPlaceId: WORK.stopPlaceId, name: WORK.name }
    // Standing at home in the evening: the clock says work -> home, since distances can't be compared.
    const choice = chooseDirection({ home: HOME, work: oldWork }, at(17), northOf(HOME_POSITION, 100))
    expect(choice).toEqual({ route: { from: oldWork, to: HOME }, reason: 'afternoon' })
  })
})

describe('chooseDirection without a position (by the clock)', () => {
  it('goes to work before noon', () => {
    expect(chooseDirection(SAVED, at(11, 59), null)).toEqual({
      route: { from: HOME, to: WORK },
      reason: 'morning',
    })
  })

  it('goes home from noon', () => {
    expect(chooseDirection(SAVED, at(12, 0), null)).toEqual({
      route: { from: WORK, to: HOME },
      reason: 'afternoon',
    })
  })

  it('needs both home and work', () => {
    expect(chooseDirection({ home: HOME, work: null }, at(8), null)).toBeNull()
  })
})

describe('shouldChooseDirection', () => {
  const now = at(8)
  /** A check where every rule passes; each test changes one thing. */
  function check(overrides: Partial<AutoDirectionCheck> = {}): AutoDirectionCheck {
    return {
      now,
      lastHiddenAt: new Date(now.getTime() - 10 * 60 * 60_000), // 10 hours ago
      lastManualChangeAt: null,
      route: { from: WORK, to: HOME },
      savedPlaces: SAVED,
      ...overrides,
    }
  }

  it('says yes when every rule passes', () => {
    expect(shouldChooseDirection(check())).toBe(true)
  })

  it('needs both home and work', () => {
    expect(shouldChooseDirection(check({ savedPlaces: { home: HOME, work: null } }))).toBe(false)
  })

  it('waits for a break of at least 30 minutes', () => {
    const justNow = new Date(now.getTime() - (MIN_BREAK_MS - 60_000))
    expect(shouldChooseDirection(check({ lastHiddenAt: justNow }))).toBe(false)
    const longEnough = new Date(now.getTime() - MIN_BREAK_MS)
    expect(shouldChooseDirection(check({ lastHiddenAt: longEnough }))).toBe(true)
  })

  it('counts the very first launch as after a break', () => {
    expect(shouldChooseDirection(check({ lastHiddenAt: null }))).toBe(true)
  })

  it('leaves the route alone for 30 minutes after a manual change', () => {
    const recently = new Date(now.getTime() - (MANUAL_CHANGE_HOLD_MS - 60_000))
    expect(shouldChooseDirection(check({ lastManualChangeAt: recently }))).toBe(false)
    const longAgo = new Date(now.getTime() - MANUAL_CHANGE_HOLD_MS)
    expect(shouldChooseDirection(check({ lastManualChangeAt: longAgo }))).toBe(true)
  })

  it('works for home/work in either direction, and for an empty route', () => {
    expect(shouldChooseDirection(check({ route: { from: HOME, to: WORK } }))).toBe(true)
    expect(shouldChooseDirection(check({ route: { from: null, to: null } }))).toBe(true)
    expect(shouldChooseDirection(check({ route: { from: HOME, to: null } }))).toBe(true)
  })

  it('never replaces a different route the user set up', () => {
    expect(shouldChooseDirection(check({ route: { from: HOME, to: OTHER_STOP } }))).toBe(false)
    expect(shouldChooseDirection(check({ route: { from: OTHER_STOP, to: WORK } }))).toBe(false)
  })
})

describe('sameRoute', () => {
  it('compares both sides', () => {
    expect(sameRoute({ from: HOME, to: WORK }, { from: HOME, to: WORK })).toBe(true)
    expect(sameRoute({ from: HOME, to: WORK }, { from: WORK, to: HOME })).toBe(false)
  })

  it('treats two empty sides as equal', () => {
    expect(sameRoute({ from: HOME, to: null }, { from: HOME, to: null })).toBe(true)
  })
})

describe('directionNote', () => {
  it('has a note for every reason', () => {
    for (const reason of ['nearHome', 'nearWork', 'morning', 'afternoon'] as const) {
      expect(directionNote(reason).length).toBeGreaterThan(0)
    }
  })
})
