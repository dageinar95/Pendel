import { describe, expect, it } from 'vitest'
import {
  CLIENT_NAME,
  EnturError,
  fetchTrips,
  parseStopSearchResponse,
  parseTripResponse,
  searchStops,
  toEnturLocation,
  type Location,
} from '../src/lib/entur'

const OSLO_S: Location = { kind: 'stop', stopPlaceId: 'NSR:StopPlace:337' }
const LILLESTROM: Location = { kind: 'stop', stopPlaceId: 'NSR:StopPlace:451' }

// A trimmed copy of a real Entur answer: one train, then a walk.
const SAMPLE_RESPONSE = {
  data: {
    trip: {
      tripPatterns: [
        {
          aimedStartTime: '2026-12-17T13:24:00+01:00',
          expectedStartTime: '2026-12-17T13:26:00+01:00',
          aimedEndTime: '2026-12-17T13:40:00+01:00',
          expectedEndTime: '2026-12-17T13:42:00+01:00',
          legs: [
            {
              mode: 'rail',
              aimedStartTime: '2026-12-17T13:24:00+01:00',
              expectedStartTime: '2026-12-17T13:26:00+01:00',
              aimedEndTime: '2026-12-17T13:34:00+01:00',
              expectedEndTime: '2026-12-17T13:36:00+01:00',
              realtime: true,
              distance: 17476,
              fromPlace: { name: 'Oslo S', quay: { publicCode: '11' } },
              toPlace: { name: 'Lillestrøm stasjon', quay: { publicCode: '4' } },
              line: { publicCode: 'RE11', name: 'Eidsvoll-Oslo S-Skien' },
            },
            {
              mode: 'foot',
              aimedStartTime: '2026-12-17T13:36:00+01:00',
              expectedStartTime: '2026-12-17T13:36:00+01:00',
              aimedEndTime: '2026-12-17T13:40:00+01:00',
              expectedEndTime: '2026-12-17T13:42:00+01:00',
              realtime: false,
              distance: 276.5,
              // Entur sends "" when a stop has no platform code.
              fromPlace: { name: 'Lillestrøm stasjon', quay: { publicCode: '' } },
              toPlace: { name: 'Destinasjon', quay: null },
              line: null,
            },
          ],
        },
      ],
    },
  },
}

/**
 * Builds a fake `fetch` that records what it was called with and answers with
 * `body` and `status`. Plays the role of a mocked HTTP client.
 */
function fakeFetch(body: unknown, status = 200) {
  const calls: { url: string; init: RequestInit }[] = []
  const fn = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(url), init: init ?? {} })
    return new Response(JSON.stringify(body), { status })
  }
  return { fn: fn as typeof fetch, calls }
}

describe('toEnturLocation', () => {
  it('sends a stop place as "place"', () => {
    expect(toEnturLocation(OSLO_S)).toEqual({ place: 'NSR:StopPlace:337' })
  })

  it('sends a coordinate as "coordinates"', () => {
    const here: Location = { kind: 'coordinates', latitude: 59.91, longitude: 10.75 }
    expect(toEnturLocation(here)).toEqual({ coordinates: { latitude: 59.91, longitude: 10.75 } })
  })
})

describe('parseTripResponse', () => {
  it('maps trips and legs to our own types', () => {
    const [trip] = parseTripResponse(SAMPLE_RESPONSE)

    expect(trip.aimedDeparture).toEqual(new Date('2026-12-17T12:24:00Z'))
    expect(trip.expectedDeparture).toEqual(new Date('2026-12-17T12:26:00Z'))
    expect(trip.expectedArrival).toEqual(new Date('2026-12-17T12:42:00Z'))
    expect(trip.legs).toHaveLength(2)

    const train = trip.legs[0]
    expect(train.mode).toBe('rail')
    expect(train.lineCode).toBe('RE11')
    expect(train.platform).toBe('11')
    expect(train.toPlatform).toBe('4')
    expect(train.distanceMeters).toBe(17476)
    expect(train.realtime).toBe(true)
    expect(train.aimedArrival).toEqual(new Date('2026-12-17T12:34:00Z')) // scheduled, before the delay
    expect(train.expectedArrival).toEqual(new Date('2026-12-17T12:36:00Z'))
  })

  it('gives walking legs no line and no platform', () => {
    const walk = parseTripResponse(SAMPLE_RESPONSE)[0].legs[1]
    expect(walk.mode).toBe('foot')
    expect(walk.lineCode).toBeNull()
    expect(walk.lineName).toBeNull()
    expect(walk.platform).toBeNull() // "" from Entur becomes null
    expect(walk.toPlatform).toBeNull()
    expect(walk.distanceMeters).toBe(276.5)
  })

  it('returns an empty list when Entur finds no trips', () => {
    expect(parseTripResponse({ data: { trip: { tripPatterns: [] } } })).toEqual([])
  })

  it('throws when the response contains GraphQL errors', () => {
    const json = { errors: [{ message: 'Unknown stop place' }] }
    expect(() => parseTripResponse(json)).toThrow(EnturError)
  })
})

describe('fetchTrips', () => {
  it('posts the query with the client name header and variables', async () => {
    const { fn, calls } = fakeFetch(SAMPLE_RESPONSE)
    const departAfter = new Date('2026-12-17T12:00:00Z')

    const trips = await fetchTrips(OSLO_S, LILLESTROM, { departAfter, count: 3 }, fn)

    expect(trips).toHaveLength(1)
    expect(calls).toHaveLength(1)
    const { url, init } = calls[0]
    expect(url).toBe('https://api.entur.io/journey-planner/v3/graphql')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['ET-Client-Name']).toBe(CLIENT_NAME)

    const body = JSON.parse(init.body as string)
    expect(body.variables).toEqual({
      from: { place: 'NSR:StopPlace:337' },
      to: { place: 'NSR:StopPlace:451' },
      dateTime: '2026-12-17T12:00:00.000Z',
      count: 3,
    })
  })

  it('sends the search window when one is given', async () => {
    const { fn, calls } = fakeFetch(SAMPLE_RESPONSE)
    await fetchTrips(OSLO_S, LILLESTROM, { count: 50, searchWindowMinutes: 60 }, fn)
    const body = JSON.parse(calls[0].init.body as string)
    expect(body.variables.searchWindow).toBe(60)
    expect(body.query).toContain('searchWindow: $searchWindow')
  })

  it('throws EnturError on an HTTP error status', async () => {
    const { fn } = fakeFetch({}, 503)
    await expect(fetchTrips(OSLO_S, LILLESTROM, {}, fn)).rejects.toThrow(EnturError)
  })

  it('throws EnturError when the network is unreachable', async () => {
    const failing = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    await expect(fetchTrips(OSLO_S, LILLESTROM, {}, failing)).rejects.toThrow(EnturError)
  })
})

// A trimmed copy of real geocoder answers: stops for "lillestr", plus an address.
const SAMPLE_PLACE_SEARCH = {
  features: [
    {
      geometry: { coordinates: [11.045364, 59.952915] as [number, number] },
      properties: {
        id: 'NSR:StopPlace:62339',
        name: 'Lillestrøm stasjon',
        layer: 'venue',
        locality: 'Lillestrøm',
        // Repeats and a mix of categories, as Entur really sends them.
        category: ['onstreetBus', 'railStation', 'onstreetBus', 'someNewCategory'],
      },
    },
    {
      geometry: { coordinates: [11.042912, 59.954148] as [number, number] },
      properties: { id: 'NSR:StopPlace:62790', name: 'Lillestrøm bussterminal', layer: 'venue' },
    },
    // The same stop again, as when two sources both know it: should be skipped.
    {
      geometry: { coordinates: [11.042912, 59.954148] as [number, number] },
      properties: { id: 'NSR:StopPlace:62790', name: 'Lillestrøm bussterminal', layer: 'venue' },
    },
    // Not a stop place, so it should be skipped.
    {
      geometry: { coordinates: [11.04, 59.95] as [number, number] },
      properties: { id: 'GOOGLE:POI:123', name: 'Lillestrøm torv', layer: 'venue', locality: 'Lillestrøm' },
    },
    {
      geometry: { coordinates: [10.749404, 59.911378] as [number, number] },
      properties: { id: '285717643', name: 'Karl Johans gate 1', layer: 'address', locality: 'Oslo', category: ['vegadresse'] },
    },
  ],
}

describe('parseStopSearchResponse', () => {
  const results = parseStopSearchResponse(SAMPLE_PLACE_SEARCH)

  it('keeps each stop place once and maps its fields', () => {
    expect(results.slice(0, 2)).toEqual([
      {
        id: 'NSR:StopPlace:62339',
        name: 'Lillestrøm stasjon',
        locality: 'Lillestrøm',
        modes: ['rail', 'bus'], // unique, train first, unknown category ignored
        latitude: 59.952915, // GeoJSON sends [longitude, latitude]
        longitude: 11.045364,
      },
      {
        id: 'NSR:StopPlace:62790',
        name: 'Lillestrøm bussterminal',
        locality: null,
        modes: [],
        latitude: 59.954148,
        longitude: 11.042912,
      },
    ])
  })

  it('skips anything that is not a stop place, such as points of interest and addresses', () => {
    expect(results.map((r) => r.name)).toEqual(['Lillestrøm stasjon', 'Lillestrøm bussterminal'])
  })
})

describe('searchStops', () => {
  it('sends the text, client name header and stop-only filter', async () => {
    const { fn, calls } = fakeFetch(SAMPLE_PLACE_SEARCH)

    const stops = await searchStops('  Lillestrøm st ', { maxResults: 5 }, fn)

    expect(stops).toHaveLength(2)
    const url = new URL(calls[0].url)
    expect(url.origin + url.pathname).toBe('https://api.entur.io/geocoder/v1/autocomplete')
    expect(url.searchParams.get('text')).toBe('Lillestrøm st')
    expect(url.searchParams.get('layers')).toBe('venue')
    expect(url.searchParams.get('size')).toBe('5')
    expect((calls[0].init.headers as Record<string, string>)['ET-Client-Name']).toBe(CLIENT_NAME)
  })

  it('does not call Entur for text shorter than two letters', async () => {
    const { fn, calls } = fakeFetch(SAMPLE_PLACE_SEARCH)
    expect(await searchStops(' o ', {}, fn)).toEqual([])
    expect(calls).toHaveLength(0)
  })

  it('throws EnturError on an HTTP error status', async () => {
    const { fn } = fakeFetch({}, 500)
    await expect(searchStops('oslo', {}, fn)).rejects.toThrow(EnturError)
  })
})
