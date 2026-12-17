import { describe, expect, it } from 'vitest'
import {
  addRecentPlace,
  loadAutoDirectionByLocation,
  loadLastHiddenAt,
  loadLastManualChangeAt,
  saveAutoDirectionByLocation,
  saveLastHiddenAt,
  saveLastManualChangeAt,
  choosePlace,
  flipRoute,
  loadRecentPlaces,
  loadRoute,
  loadSavedPlaces,
  loadTimelineExpanded,
  migrateOldStorageKeys,
  MAX_RECENT_SHOWN,
  parsePlace,
  placeFromSearchResult,
  placeLabel,
  placeToLocation,
  recentPlacesToShow,
  samePlace,
  saveRecentPlaces,
  saveRoute,
  saveSavedPlaces,
  savedPlaceShortcuts,
  saveTimelineExpanded,
  type AddressChoice,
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
const HOME_ADDRESS: AddressChoice = {
  kind: 'address',
  id: '285717643',
  name: 'Karl Johans gate 1',
  latitude: 59.911378,
  longitude: 10.749404,
}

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
    storage.setItem('pendel.startPoint', JSON.stringify(OSLO_S))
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
    storage.setItem('pendel.recentStops', JSON.stringify([SKI, { kind: 'stop' }, 42]))
    expect(loadRecentPlaces(storage)).toEqual([SKI])
    storage.setItem('pendel.recentStops', 'not json')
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

describe('addresses', () => {
  it('are compared by id', () => {
    expect(samePlace(HOME_ADDRESS, { ...HOME_ADDRESS })).toBe(true)
    expect(samePlace(HOME_ADDRESS, { ...HOME_ADDRESS, id: 'other' })).toBe(false)
    expect(samePlace(HOME_ADDRESS, OSLO_S)).toBe(false)
  })

  it('are shown by name', () => {
    expect(placeLabel(HOME_ADDRESS)).toBe('Karl Johans gate 1')
  })

  it('are planned from their coordinates', async () => {
    expect(await placeToLocation(HOME_ADDRESS)).toEqual({
      kind: 'coordinates',
      latitude: 59.911378,
      longitude: 10.749404,
    })
  })

  it('survive saving and loading', () => {
    expect(parsePlace(JSON.stringify(HOME_ADDRESS))).toEqual(HOME_ADDRESS)
  })

  it('are rejected without coordinates', () => {
    expect(parsePlace('{"kind":"address","id":"1","name":"A"}')).toBeNull()
  })
})

describe('placeFromSearchResult', () => {
  const base = { name: 'n', locality: null, modes: [], latitude: 59.9, longitude: 10.7 }

  it('makes a stop with its coordinates', () => {
    expect(placeFromSearchResult({ ...base, kind: 'stop', id: 'NSR:StopPlace:1' })).toEqual({
      kind: 'stop',
      stopPlaceId: 'NSR:StopPlace:1',
      name: 'n',
      latitude: 59.9,
      longitude: 10.7,
    })
  })

  it('makes an address', () => {
    expect(placeFromSearchResult({ ...base, kind: 'address', id: '42' })).toEqual({
      kind: 'address',
      id: '42',
      name: 'n',
      latitude: 59.9,
      longitude: 10.7,
    })
  })
})

describe('stop coordinates', () => {
  it('are kept when saved', () => {
    const withPosition = { ...OSLO_S, latitude: 59.91, longitude: 10.75 }
    expect(parsePlace(JSON.stringify(withPosition))).toEqual(withPosition)
  })

  it('may be missing on stops saved by older versions', () => {
    expect(parsePlace(JSON.stringify(OSLO_S))).toEqual(OSLO_S)
  })
})

describe('saveSavedPlaces and loadSavedPlaces', () => {
  it('has no home or work when nothing is saved', () => {
    expect(loadSavedPlaces(memoryStorage())).toEqual({ home: null, work: null })
  })

  it('reads back home and work', () => {
    const storage = memoryStorage()
    saveSavedPlaces({ home: HOME_ADDRESS, work: OSLO_S }, storage)
    expect(loadSavedPlaces(storage)).toEqual({ home: HOME_ADDRESS, work: OSLO_S })
  })

  it('removes a place saved as null', () => {
    const storage = memoryStorage()
    saveSavedPlaces({ home: HOME_ADDRESS, work: OSLO_S }, storage)
    saveSavedPlaces({ home: null, work: OSLO_S }, storage)
    expect(loadSavedPlaces(storage)).toEqual({ home: null, work: OSLO_S })
  })

  it('never loads "current location" as home or work', () => {
    const storage = memoryStorage()
    storage.setItem('pendel.home', JSON.stringify(HERE))
    expect(loadSavedPlaces(storage).home).toBeNull()
  })
})

describe('savedPlaceShortcuts', () => {
  it('offers home and work when both are set', () => {
    const shortcuts = savedPlaceShortcuts({ home: HOME_ADDRESS, work: OSLO_S })
    expect(shortcuts).toEqual([
      { icon: '🏠', label: 'Hjem', place: HOME_ADDRESS },
      { icon: '💼', label: 'Jobb', place: OSLO_S },
    ])
  })

  it('leaves out places that are not set', () => {
    expect(savedPlaceShortcuts({ home: null, work: OSLO_S }).map((s) => s.label)).toEqual(['Jobb'])
    expect(savedPlaceShortcuts({ home: null, work: null })).toEqual([])
  })
})

describe('auto direction setting', () => {
  it('is on by default and remembers being turned off and on again', () => {
    const storage = memoryStorage()
    expect(loadAutoDirectionByLocation(storage)).toBe(true)
    saveAutoDirectionByLocation(false, storage)
    expect(loadAutoDirectionByLocation(storage)).toBe(false)
    saveAutoDirectionByLocation(true, storage)
    expect(loadAutoDirectionByLocation(storage)).toBe(true)
  })
})

describe('saved times', () => {
  it('are null until saved', () => {
    const storage = memoryStorage()
    expect(loadLastHiddenAt(storage)).toBeNull()
    expect(loadLastManualChangeAt(storage)).toBeNull()
  })

  it('read back the same moment', () => {
    const storage = memoryStorage()
    const time = new Date('2026-12-17T07:30:00Z')
    saveLastHiddenAt(time, storage)
    saveLastManualChangeAt(time, storage)
    expect(loadLastHiddenAt(storage)).toEqual(time)
    expect(loadLastManualChangeAt(storage)).toEqual(time)
  })

  it('give null for unreadable text', () => {
    const storage = memoryStorage()
    storage.setItem('pendel.lastHiddenAt', 'yesterday')
    expect(loadLastHiddenAt(storage)).toBeNull()
  })
})

describe('migrateOldStorageKeys', () => {
  it('moves data saved under the old app name to the new keys', () => {
    const storage = memoryStorage()
    storage.setItem('raskestevei.from', JSON.stringify(OSLO_S))
    storage.setItem('raskestevei.timelineExpanded', 'true')

    migrateOldStorageKeys(storage)

    expect(loadRoute(storage).from).toEqual(OSLO_S)
    expect(loadTimelineExpanded(storage)).toBe(true)
    expect(storage.getItem('raskestevei.from')).toBeNull() // old key removed
    expect(storage.getItem('raskestevei.timelineExpanded')).toBeNull()
  })

  it('keeps a value already saved under the new key', () => {
    const storage = memoryStorage()
    storage.setItem('raskestevei.from', JSON.stringify(OSLO_S))
    storage.setItem('pendel.from', JSON.stringify(SKI))

    migrateOldStorageKeys(storage)

    expect(loadRoute(storage).from).toEqual(SKI)
  })

  it('leaves keys of other apps alone', () => {
    const storage = memoryStorage()
    storage.setItem('someOtherApp.setting', 'x')
    migrateOldStorageKeys(storage)
    expect(storage.getItem('someOtherApp.setting')).toBe('x')
  })
})
