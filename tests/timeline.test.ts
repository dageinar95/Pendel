import { describe, expect, it } from 'vitest'
import type { Leg, Trip } from '../src/lib/entur'
import {
  buildCompactRoute,
  buildTimeline,
  formatDistance,
  platformWord,
  stationKey,
} from '../src/lib/timeline'

/** Local clock time on the test day as a Date, e.g. at('14:26:47'). */
function at(time: string): Date {
  return new Date(`2026-12-17T${time}+01:00`)
}

/** Builds a leg; only the fields the timeline uses need to be realistic. */
function leg(fields: {
  mode: string
  from: string
  to: string
  departs: string
  arrives: string
  lineCode?: string
  platform?: string
  toPlatform?: string
  distanceMeters?: number
}): Leg {
  return {
    mode: fields.mode,
    lineCode: fields.lineCode ?? null,
    lineName: null,
    fromName: fields.from,
    toName: fields.to,
    platform: fields.platform ?? null,
    toPlatform: fields.toPlatform ?? null,
    distanceMeters: fields.distanceMeters ?? 0,
    aimedDeparture: at(fields.departs),
    expectedDeparture: at(fields.departs),
    aimedArrival: at(fields.arrives),
    expectedArrival: at(fields.arrives),
    realtime: false,
  }
}

function tripOf(legs: Leg[]): Trip {
  return {
    aimedDeparture: legs[0].expectedDeparture,
    expectedDeparture: legs[0].expectedDeparture,
    aimedArrival: legs[legs.length - 1].expectedArrival,
    expectedArrival: legs[legs.length - 1].expectedArrival,
    legs,
  }
}

// Shaped like a real Entur answer: walk, bus, walk to the platform, wait, train.
const WALK_BUS_TRAIN = tripOf([
  leg({ mode: 'foot', from: 'Origin', to: 'Rognebærlia', departs: '14:26:47', arrives: '14:53:30', distanceMeters: 1878.5 }),
  leg({ mode: 'bus', from: 'Rognebærlia', to: 'Myrvoll stasjon', departs: '14:53:30', arrives: '14:57:30', lineCode: '81' }),
  leg({ mode: 'foot', from: 'Myrvoll stasjon', to: 'Myrvoll stasjon', departs: '14:57:30', arrives: '15:01:18', toPlatform: '2', distanceMeters: 276.47 }),
  leg({ mode: 'rail', from: 'Myrvoll stasjon', to: 'Oslo S', departs: '15:06:00', arrives: '15:29:00', lineCode: 'L2', platform: '2', toPlatform: '7' }),
])

describe('buildTimeline', () => {
  const timeline = buildTimeline(WALK_BUS_TRAIN, 'Min posisjon')

  it('alternates places and steps, starting and ending with a place', () => {
    expect(timeline.map((entry) => entry.kind)).toEqual([
      'place', 'walk', 'place', 'ride', 'place', 'ride', 'place',
    ])
  })

  it('uses the given start name instead of Entur\'s "Origin"', () => {
    expect(timeline[0]).toMatchObject({ kind: 'place', name: 'Min posisjon', time: at('14:26:47') })
  })

  it('shows walks with distance and minutes', () => {
    expect(timeline[1]).toEqual({ kind: 'walk', distanceMeters: 1878.5, durationMinutes: 27 })
  })

  it('shows rides with mode, line and minutes', () => {
    expect(timeline[3]).toMatchObject({ kind: 'ride', mode: 'bus', lineCode: '81', durationMinutes: 4 })
    expect(timeline[5]).toMatchObject({ kind: 'ride', mode: 'rail', lineCode: 'L2', durationMinutes: 23 })
  })

  it('merges two platforms of one station, counting the walk as transfer time', () => {
    // Arrive by bus 14:57:30, walk to platform 2, train leaves 15:06: one place, not two.
    expect(timeline[4]).toEqual({
      kind: 'place',
      name: 'Myrvoll stasjon',
      time: at('15:06:00'),
      aimedTime: at('15:06:00'), // no delay in this sample
      arrivedAt: at('14:57:30'),
      platform: '2',
      waitMinutes: 9, // 8.5 minutes, rounded
    })
  })

  it('ends at the destination with the arrival time and platform', () => {
    expect(timeline[6]).toEqual({
      kind: 'place',
      name: 'Oslo S',
      time: at('15:29:00'),
      aimedTime: at('15:29:00'),
      arrivedAt: at('15:29:00'),
      platform: '7',
      waitMinutes: 0,
    })
  })

  it('counts very short steps as at least one minute', () => {
    const quick = tripOf([
      leg({ mode: 'foot', from: 'A', to: 'B', departs: '12:00:00', arrives: '12:00:20', distanceMeters: 15 }),
    ])
    expect(buildTimeline(quick, 'A')[1]).toMatchObject({ kind: 'walk', durationMinutes: 1 })
  })

  it('uses the given destination name instead of Entur\'s', () => {
    const toHere = buildTimeline(WALK_BUS_TRAIN, 'Oslo S', 'Min posisjon')
    expect(toHere[toHere.length - 1]).toMatchObject({ kind: 'place', name: 'Min posisjon' })
  })

  it('returns nothing for a trip without legs', () => {
    expect(buildTimeline({ ...WALK_BUS_TRAIN, legs: [] }, 'A')).toEqual([])
  })
})

describe('stationKey', () => {
  it('keeps the name up to "stasjon"', () => {
    expect(stationKey('Ski stasjon')).toBe('ski stasjon')
    expect(stationKey('Ski stasjon jernbaneveien')).toBe('ski stasjon')
    expect(stationKey('Lillestrøm stasjon')).toBe('lillestrøm stasjon')
  })

  it('uses the whole name when there is no separate word "stasjon"', () => {
    expect(stationKey('Oslo S')).toBe('oslo s')
    expect(stationKey('Skistasjon')).toBe('skistasjon')
  })

  it('ignores upper and lower case', () => {
    expect(stationKey('SKI Stasjon')).toBe(stationKey('Ski stasjon'))
  })
})

describe('scheduled times on the timeline', () => {
  // A train scheduled 13:00 -> 13:20 runs 3 minutes late; the bus after it is on time.
  const lateTrain: Leg = {
    ...leg({ mode: 'rail', from: 'Oslo S', to: 'Ski stasjon', departs: '13:03:00', arrives: '13:23:00' }),
    aimedDeparture: at('13:00:00'),
    aimedArrival: at('13:20:00'),
  }
  const bus = leg({ mode: 'bus', from: 'Ski stasjon', to: 'Kråkstad', departs: '13:30:00', arrives: '13:45:00' })
  const timeline = buildTimeline(tripOf([lateTrain, bus]), 'Oslo S')

  it('gives the start both the expected and the scheduled departure', () => {
    expect(timeline[0]).toMatchObject({ time: at('13:03:00'), aimedTime: at('13:00:00') })
  })

  it('gives a transfer the scheduled departure of the next leg', () => {
    expect(timeline[2]).toMatchObject({ name: 'Ski stasjon', time: at('13:30:00'), aimedTime: at('13:30:00') })
  })

  it('gives the destination the scheduled arrival', () => {
    const late = tripOf([lateTrain])
    expect(buildTimeline(late, 'Oslo S')[2]).toMatchObject({ time: at('13:23:00'), aimedTime: at('13:20:00') })
  })

  it('keeps the scheduled time of the place you leave from when merging a station', () => {
    const lateBus: Leg = { ...bus, fromName: 'Ski stasjon jernbaneveien', expectedDeparture: at('13:32:00') }
    const walk = leg({ mode: 'foot', from: 'Ski stasjon', to: 'Ski stasjon jernbaneveien', departs: '13:23:00', arrives: '13:27:00' })
    const merged = buildTimeline(tripOf([lateTrain, walk, lateBus]), 'Oslo S')[2]
    expect(merged).toMatchObject({ name: 'Ski stasjon', time: at('13:32:00'), aimedTime: at('13:30:00') })
  })
})

describe('merging stops of the same station', () => {
  // Train to Ski stasjon, walk to the bus stop "Ski stasjon jernbaneveien", bus onwards.
  const TRAIN_WALK_BUS = tripOf([
    leg({ mode: 'rail', from: 'Langhus stasjon', to: 'Ski stasjon', departs: '13:28:00', arrives: '13:34:00', lineCode: 'L2', platform: '1', toPlatform: '3' }),
    leg({ mode: 'foot', from: 'Ski stasjon', to: 'Ski stasjon jernbaneveien', departs: '13:34:00', arrives: '13:38:00', distanceMeters: 250 }),
    leg({ mode: 'bus', from: 'Ski stasjon jernbaneveien', to: 'Kråkstad', departs: '13:42:00', arrives: '13:55:00', lineCode: '500', platform: 'B' }),
  ])

  it('shows "Ski stasjon" once, without the walk in between', () => {
    const timeline = buildTimeline(TRAIN_WALK_BUS, 'Langhus stasjon')
    expect(timeline.map((entry) => entry.kind)).toEqual(['place', 'ride', 'place', 'ride', 'place'])
    expect(timeline[2]).toEqual({
      kind: 'place',
      name: 'Ski stasjon', // the shorter name: the station itself
      time: at('13:42:00'), // when the bus leaves
      aimedTime: at('13:42:00'),
      arrivedAt: at('13:34:00'), // when the train got in
      platform: 'B', // where the bus leaves from
      waitMinutes: 8, // 4 min walk + 4 min wait
    })
  })

  it('merges the same way in the one-line route', () => {
    const compact = buildCompactRoute(buildTimeline(TRAIN_WALK_BUS, 'Langhus stasjon'))
    expect(compact).toEqual([
      { kind: 'ride', mode: 'rail', lineCode: 'L2' },
      { kind: 'place', name: 'Ski stasjon' },
      { kind: 'ride', mode: 'bus', lineCode: '500' },
      { kind: 'place', name: 'Kråkstad' },
    ])
  })

  it('counts the walk as transfer time even when the bus leaves the moment you arrive', () => {
    const tight = tripOf([
      leg({ mode: 'rail', from: 'A stasjon', to: 'Ski stasjon', departs: '13:00:00', arrives: '13:34:00' }),
      leg({ mode: 'foot', from: 'Ski stasjon', to: 'Ski stasjon jernbaneveien', departs: '13:34:00', arrives: '13:38:00', distanceMeters: 250 }),
      leg({ mode: 'bus', from: 'Ski stasjon jernbaneveien', to: 'Kråkstad', departs: '13:38:00', arrives: '13:55:00' }),
    ])
    expect(buildTimeline(tight, 'A stasjon')[2]).toMatchObject({ name: 'Ski stasjon', waitMinutes: 4 })
  })

  it('merges at the destination too, with the arrival time and no transfer time', () => {
    const endsWithWalk = tripOf([
      leg({ mode: 'rail', from: 'Oslo S', to: 'Lillestrøm stasjon', departs: '13:00:00', arrives: '13:10:00', toPlatform: '4' }),
      leg({ mode: 'foot', from: 'Lillestrøm stasjon', to: 'Lillestrøm stasjon bussterminal', departs: '13:10:00', arrives: '13:14:00', distanceMeters: 300 }),
    ])
    const timeline = buildTimeline(endsWithWalk, 'Oslo S')
    expect(timeline.map((entry) => entry.kind)).toEqual(['place', 'ride', 'place'])
    expect(timeline[2]).toMatchObject({
      name: 'Lillestrøm stasjon',
      time: at('13:14:00'),
      waitMinutes: 0,
    })
  })

  it('keeps the walk between two different stations', () => {
    const twoStations = tripOf([
      leg({ mode: 'rail', from: 'Oslo S', to: 'Ski stasjon', departs: '13:00:00', arrives: '13:20:00' }),
      leg({ mode: 'foot', from: 'Ski stasjon', to: 'Kråkstad stasjon', departs: '13:20:00', arrives: '14:30:00', distanceMeters: 6000 }),
    ])
    const kinds = buildTimeline(twoStations, 'Oslo S').map((entry) => entry.kind)
    expect(kinds).toEqual(['place', 'ride', 'place', 'walk', 'place'])
  })
})

describe('formatDistance', () => {
  it('rounds short distances to 10 m', () => {
    expect(formatDistance(276.47)).toBe('280 m')
    expect(formatDistance(64)).toBe('60 m')
  })

  it('never says 0 m', () => {
    expect(formatDistance(3)).toBe('10 m')
  })

  it('uses km with a decimal comma from 1 km', () => {
    expect(formatDistance(1878.5)).toBe('1,9 km')
    expect(formatDistance(1000)).toBe('1,0 km')
  })
})

describe('platformWord', () => {
  const timeline = buildTimeline(WALK_BUS_TRAIN, 'Min posisjon')

  it('says "Spor" where a train leaves', () => {
    expect(platformWord(timeline, 4)).toBe('Spor') // Myrvoll stasjon, before the L2 train
  })

  it('says "Spor" at a destination reached by train', () => {
    expect(platformWord(timeline, 6)).toBe('Spor') // Oslo S
  })

  it('says "Plattform" where a bus leaves', () => {
    expect(platformWord(timeline, 2)).toBe('Plattform') // Rognebærlia, before bus 81
  })
})

describe('buildCompactRoute', () => {
  it('lists walks, rides and places on one line, without the start', () => {
    const compact = buildCompactRoute(buildTimeline(WALK_BUS_TRAIN, 'Min posisjon'))
    expect(compact).toEqual([
      { kind: 'walk' },
      { kind: 'place', name: 'Rognebærlia' },
      { kind: 'ride', mode: 'bus', lineCode: '81' },
      { kind: 'place', name: 'Myrvoll stasjon' },
      { kind: 'ride', mode: 'rail', lineCode: 'L2' },
      { kind: 'place', name: 'Oslo S' },
    ])
  })

  it('keeps a walk between two different places', () => {
    const walkOnly = tripOf([
      leg({ mode: 'foot', from: 'A', to: 'B', departs: '12:00:00', arrives: '12:10:00', distanceMeters: 800 }),
    ])
    expect(buildCompactRoute(buildTimeline(walkOnly, 'Min posisjon'))).toEqual([
      { kind: 'walk' },
      { kind: 'place', name: 'B' },
    ])
  })
})
