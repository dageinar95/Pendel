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
  recentPlacesToShow,
  samePlace,
  saveRecentPlaces,
  saveRoute,
  saveSavedPlaces,
  savedPlaceShortcuts,
  saveTimelineExpanded,
  stopFromSearchResult,
  stopToLocation,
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
// What older versions of the app could save, before it became stops-only.
const OLD_CURRENT_LOCATION = { kind: 'currentLocation' }
const OLD_ADDRESS = {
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
    expect(flipRoute({ from: OSLO_S, to: SKI })).toEqual({ from: SKI, to: OSLO_S })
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

describe('stopToLocation', () => {
  it('uses the stop id', () => {
    expect(stopToLocation(OSLO_S)).toEqual({ kind: 'stop', stopPlaceId: 'NSR:StopPlace:Oslo S' })
  })
})

describe('saveRoute and loadRoute', () => {
  it('has no from or to when nothing is saved', () => {
    expect(loadRoute(memoryStorage())).toEqual({ from: null, to: null })
  })

  it('reads back both sides', () => {
    const storage = memoryStorage()
    saveRoute({ from: SKI, to: LILLESTROM }, storage)
    expect(loadRoute(storage)).toEqual({ from: SKI, to: LILLESTROM })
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

describe('places saved by older versions that are no longer supported', () => {
  it('are not read as stops', () => {
    expect(parsePlace(JSON.stringify(OLD_ADDRESS))).toBeNull()
    expect(parsePlace(JSON.stringify(OLD_CURRENT_LOCATION))).toBeNull()
  })

  it('are wiped from home and work', () => {
    const storage = memoryStorage()
    storage.setItem('pendel.home', JSON.stringify(OLD_ADDRESS))
    storage.setItem('pendel.work', JSON.stringify(OSLO_S))

    expect(loadSavedPlaces(storage)).toEqual({ home: null, work: OSLO_S })
    expect(storage.getItem('pendel.home')).toBeNull() // deleted, not just ignored
  })

  it('are wiped from the route', () => {
    const storage = memoryStorage()
    storage.setItem('pendel.from', JSON.stringify(OLD_CURRENT_LOCATION))
    storage.setItem('pendel.to', JSON.stringify(SKI))

    expect(loadRoute(storage)).toEqual({ from: null, to: SKI })
    expect(storage.getItem('pendel.from')).toBeNull()
  })
})

describe('stopFromSearchResult', () => {
  it('makes a stop with its coordinates', () => {
    const result = { id: 'NSR:StopPlace:1', name: 'n', locality: null, modes: [], latitude: 59.9, longitude: 10.7 }
    expect(stopFromSearchResult(result)).toEqual({
      kind: 'stop',
      stopPlaceId: 'NSR:StopPlace:1',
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
    saveSavedPlaces({ home: SKI, work: OSLO_S }, storage)
    expect(loadSavedPlaces(storage)).toEqual({ home: SKI, work: OSLO_S })
  })

  it('removes a place saved as null', () => {
    const storage = memoryStorage()
    saveSavedPlaces({ home: SKI, work: OSLO_S }, storage)
    saveSavedPlaces({ home: null, work: OSLO_S }, storage)
    expect(loadSavedPlaces(storage)).toEqual({ home: null, work: OSLO_S })
  })
})

describe('savedPlaceShortcuts', () => {
  it('offers home and work when both are set', () => {
    const shortcuts = savedPlaceShortcuts({ home: SKI, work: OSLO_S })
    expect(shortcuts).toEqual([
      { icon: '🏠', label: 'Hjem', place: SKI },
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
