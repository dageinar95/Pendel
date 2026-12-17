import { describe, expect, it } from 'vitest'
import {
  addRecentPlace,
  choosePlace,
  flipRoute,
  loadRecentPlaces,
  loadRoute,
  loadTimelineExpanded,
  MAX_RECENT_SHOWN,
  parsePlace,
  placeLabel,
  placeToLocation,
  recentPlacesToShow,
  samePlace,
  saveRecentPlaces,
  saveRoute,
  saveTimelineExpanded,
  type PlaceChoice,
  type Route,
  type StopChoice,
} from '../src/lib/settings'

/** A minimal in-memory stand-in for the browser's localStorage. */
function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
    clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() {
      return values.size
    },
  }
}

/** A stop with a made-up id, e.g. stop('Ski stasjon'). */
function stop(name: string): StopChoice {
  return { kind: 'stop', stopPlaceId: `NSR:StopPlace:${name}`, name }
}

const OSLO_S = stop('Oslo S')
const LILLESTROM = stop('Lillestrøm stasjon')
const SKI = stop('Ski stasjon')
const HERE: PlaceChoice = { kind: 'currentLocation' }

describe('samePlace', () => {
  it('compares stops by id', () => {
    expect(samePlace(OSLO_S, stop('Oslo S'))).toBe(true)
    expect(samePlace(OSLO_S, LILLESTROM)).toBe(false)
  })

  it('treats two "current location" as the same, and different from any stop', () => {
    expect(samePlace(HERE, { kind: 'currentLocation' })).toBe(true)
    expect(samePlace(HERE, OSLO_S)).toBe(false)
  })

  it('never matches null', () => {
    expect(samePlace(null, OSLO_S)).toBe(false)
    expect(samePlace(null, null)).toBe(false)
  })
})

describe('choosePlace', () => {
  const route: Route = { from: OSLO_S, to: LILLESTROM }

  it('sets the chosen side and keeps the other', () => {
    expect(choosePlace(route, 'from', SKI)).toEqual({ from: SKI, to: LILLESTROM })
    expect(choosePlace(route, 'to', SKI)).toEqual({ from: OSLO_S, to: SKI })
  })

  it('swaps when choosing what is already on the other side', () => {
    expect(choosePlace(route, 'to', OSLO_S)).toEqual({ from: LILLESTROM, to: OSLO_S })
    expect(choosePlace(route, 'from', LILLESTROM)).toEqual({ from: LILLESTROM, to: OSLO_S })
  })

  it('swaps for "current location" too', () => {
    const fromHere: Route = { from: HERE, to: LILLESTROM }
    expect(choosePlace(fromHere, 'to', HERE)).toEqual({ from: LILLESTROM, to: HERE })
  })

  it('fills an empty side', () => {
    expect(choosePlace({ from: OSLO_S, to: null }, 'to', SKI)).toEqual({ from: OSLO_S, to: SKI })
  })

  it('does not change the given route', () => {
    choosePlace(route, 'from', SKI)
    expect(route).toEqual({ from: OSLO_S, to: LILLESTROM })
  })
})

describe('flipRoute', () => {
  it('swaps from and to', () => {
    expect(flipRoute({ from: HERE, to: SKI })).toEqual({ from: SKI, to: HERE })
  })

  it('works with an empty side', () => {
    expect(flipRoute({ from: OSLO_S, to: null })).toEqual({ from: null, to: OSLO_S })
  })
})

describe('addRecentPlace', () => {
  it('puts the newest stop first', () => {
    expect(addRecentPlace([OSLO_S], SKI)).toEqual([SKI, OSLO_S])
  })

  it('moves a stop already in the list to the front instead of adding it twice', () => {
    expect(addRecentPlace([OSLO_S, SKI, LILLESTROM], LILLESTROM)).toEqual([LILLESTROM, OSLO_S, SKI])
  })

  it('keeps at most 5 stops', () => {
    const many = ['A', 'B', 'C', 'D', 'E'].map(stop)
    const result = addRecentPlace(many, stop('F'))
    expect(result.map((s) => s.name)).toEqual(['F', 'A', 'B', 'C', 'D'])
  })

  it('does not add "current location"', () => {
    expect(addRecentPlace([OSLO_S], HERE)).toEqual([OSLO_S])
  })
})

describe('recentPlacesToShow', () => {
  const recent = [OSLO_S, LILLESTROM, SKI, stop('Kolbotn stasjon'), stop('Moss stasjon')]

  it('leaves out the current from and to', () => {
    const shown = recentPlacesToShow(recent, { from: OSLO_S, to: SKI })
    expect(shown.map((s) => s.name)).toEqual(['Lillestrøm stasjon', 'Kolbotn stasjon', 'Moss stasjon'])
  })

  it(`shows at most ${MAX_RECENT_SHOWN}`, () => {
    expect(recentPlacesToShow(recent, { from: null, to: null })).toHaveLength(MAX_RECENT_SHOWN)
  })
})

describe('placeToLocation', () => {
  it('uses the stop id for a stop, without asking for the position', async () => {
    const neverCalled = async () => {
      throw new Error('should not ask for the position')
    }
    expect(await placeToLocation(OSLO_S, neverCalled)).toEqual({
      kind: 'stop',
      stopPlaceId: 'NSR:StopPlace:Oslo S',
    })
  })

  it('uses the phone position for "current location"', async () => {
    const fakePosition = async () => ({ latitude: 59.91, longitude: 10.75 })
    expect(await placeToLocation(HERE, fakePosition)).toEqual({
      kind: 'coordinates',
      latitude: 59.91,
      longitude: 10.75,
    })
  })
})

describe('placeLabel', () => {
  it('shows the stop name, or "Min posisjon"', () => {
    expect(placeLabel(OSLO_S)).toBe('Oslo S')
    expect(placeLabel(HERE)).toBe('Min posisjon')
  })
})

describe('saveRoute and loadRoute', () => {
  it('has no from or to when nothing is saved', () => {
    expect(loadRoute(memoryStorage())).toEqual({ from: null, to: null })
  })

  it('reads back both sides', () => {
    const storage = memoryStorage()
    saveRoute({ from: HERE, to: LILLESTROM }, storage)
    expect(loadRoute(storage)).toEqual({ from: HERE, to: LILLESTROM })
  })

  it('clears a side saved as null', () => {
    const storage = memoryStorage()
    saveRoute({ from: OSLO_S, to: LILLESTROM }, storage)
    saveRoute({ from: OSLO_S, to: null }, storage)
    expect(loadRoute(storage)).toEqual({ from: OSLO_S, to: null })
  })

  it('reads a start saved by the older app version as "from"', () => {
    const storage = memoryStorage()
    storage.setItem('raskestevei.startPoint', JSON.stringify(OSLO_S))
    expect(loadRoute(storage)).toEqual({ from: OSLO_S, to: null })
  })
})

describe('saveRecentPlaces and loadRecentPlaces', () => {
  it('is empty when nothing is saved', () => {
    expect(loadRecentPlaces(memoryStorage())).toEqual([])
  })

  it('reads back the list in order', () => {
    const storage = memoryStorage()
    saveRecentPlaces([SKI, OSLO_S], storage)
    expect(loadRecentPlaces(storage)).toEqual([SKI, OSLO_S])
  })

  it('skips broken entries and ignores a broken list', () => {
    const storage = memoryStorage()
    storage.setItem('raskestevei.recentStops', JSON.stringify([SKI, { kind: 'stop' }, 42]))
    expect(loadRecentPlaces(storage)).toEqual([SKI])
    storage.setItem('raskestevei.recentStops', 'not json')
    expect(loadRecentPlaces(storage)).toEqual([])
  })
})

describe('parsePlace', () => {
  it('rejects text that is not JSON', () => {
    expect(parsePlace('not json')).toBeNull()
  })

  it('rejects JSON with the wrong shape', () => {
    expect(parsePlace('42')).toBeNull()
    expect(parsePlace('null')).toBeNull()
    expect(parsePlace('{"kind":"stop","name":"Oslo S"}')).toBeNull() // id missing
    expect(parsePlace('{"kind":"somethingElse"}')).toBeNull()
  })

  it('drops unexpected extra fields', () => {
    const text = '{"kind":"stop","stopPlaceId":"NSR:StopPlace:1","name":"A","extra":true}'
    expect(parsePlace(text)).toEqual({ kind: 'stop', stopPlaceId: 'NSR:StopPlace:1', name: 'A' })
  })
})

describe('loadTimelineExpanded and saveTimelineExpanded', () => {
  it('is collapsed by default', () => {
    expect(loadTimelineExpanded(memoryStorage())).toBe(false)
  })

  it('remembers the last choice', () => {
    const storage = memoryStorage()
    saveTimelineExpanded(true, storage)
    expect(loadTimelineExpanded(storage)).toBe(true)
    saveTimelineExpanded(false, storage)
    expect(loadTimelineExpanded(storage)).toBe(false)
  })
})
