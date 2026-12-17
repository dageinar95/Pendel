import { describe, expect, it } from 'vitest'
import {
  loadStartPoint,
  loadTimelineExpanded,
  parseStartPoint,
  saveStartPoint,
  saveTimelineExpanded,
  startPointLabel,
  startPointToLocation,
  type StartPoint,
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

const OSLO_S: StartPoint = { kind: 'stop', stopPlaceId: 'NSR:StopPlace:59872', name: 'Oslo S' }

describe('saveStartPoint and loadStartPoint', () => {
  it('returns null when nothing is saved', () => {
    expect(loadStartPoint(memoryStorage())).toBeNull()
  })

  it('reads back a saved stop', () => {
    const storage = memoryStorage()
    saveStartPoint(OSLO_S, storage)
    expect(loadStartPoint(storage)).toEqual(OSLO_S)
  })

  it('reads back "current location"', () => {
    const storage = memoryStorage()
    saveStartPoint({ kind: 'currentLocation' }, storage)
    expect(loadStartPoint(storage)).toEqual({ kind: 'currentLocation' })
  })

  it('replaces an earlier choice', () => {
    const storage = memoryStorage()
    saveStartPoint(OSLO_S, storage)
    saveStartPoint({ kind: 'currentLocation' }, storage)
    expect(loadStartPoint(storage)).toEqual({ kind: 'currentLocation' })
  })
})

describe('parseStartPoint', () => {
  it('rejects text that is not JSON', () => {
    expect(parseStartPoint('not json')).toBeNull()
  })

  it('rejects JSON with the wrong shape', () => {
    expect(parseStartPoint('42')).toBeNull()
    expect(parseStartPoint('null')).toBeNull()
    expect(parseStartPoint('{"kind":"stop","name":"Oslo S"}')).toBeNull() // id missing
    expect(parseStartPoint('{"kind":"somethingElse"}')).toBeNull()
  })

  it('drops unexpected extra fields', () => {
    const text = '{"kind":"stop","stopPlaceId":"NSR:StopPlace:1","name":"A","extra":true}'
    expect(parseStartPoint(text)).toEqual({ kind: 'stop', stopPlaceId: 'NSR:StopPlace:1', name: 'A' })
  })
})

describe('startPointLabel', () => {
  it('shows the stop name, or "Min posisjon"', () => {
    expect(startPointLabel(OSLO_S)).toBe('Oslo S')
    expect(startPointLabel({ kind: 'currentLocation' })).toBe('Min posisjon')
  })
})

describe('startPointToLocation', () => {
  it('uses the stop id for a stop, without asking for the position', async () => {
    const neverCalled = async () => {
      throw new Error('should not ask for the position')
    }
    expect(await startPointToLocation(OSLO_S, neverCalled)).toEqual({
      kind: 'stop',
      stopPlaceId: 'NSR:StopPlace:59872',
    })
  })

  it('uses the phone position for "current location"', async () => {
    const fakePosition = async () => ({ latitude: 59.91, longitude: 10.75 })
    expect(await startPointToLocation({ kind: 'currentLocation' }, fakePosition)).toEqual({
      kind: 'coordinates',
      latitude: 59.91,
      longitude: 10.75,
    })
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
