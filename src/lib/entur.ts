// Client for Entur's Journey Planner API (v3, GraphQL). All Entur calls go
// through this module, so a backend can replace it later without touching the UI.
// API docs: https://developer.entur.org/pages-journeyplanner-journeyplanner

const JOURNEY_PLANNER_URL = 'https://api.entur.io/journey-planner/v3/graphql'
// Place search ("geocoder"). Plain REST, not GraphQL.
// Docs: https://developer.entur.org/pages-geocoder-intro
const GEOCODER_URL = 'https://api.entur.io/geocoder/v1/autocomplete'

// Entur asks every client to identify itself as "<organisation>-<application>".
export const CLIENT_NAME = 'pendel-pwa'

// ---------------------------------------------------------------------------
// Public types: what the rest of the app works with.
// ---------------------------------------------------------------------------

/**
 * Where a trip starts or ends: a stop place by its national id
 * (e.g. "NSR:StopPlace:337" is Oslo S), or a GPS coordinate.
 * `kind` tells the two variants apart, like a sealed interface in Java.
 */
export type Location =
  | { kind: 'stop'; stopPlaceId: string }
  | { kind: 'coordinates'; latitude: number; longitude: number }

/** One part of a trip: a single ride, or a walk between stops. */
export interface Leg {
  /** Transport mode as Entur names it, e.g. "rail", "bus", "tram", "foot". */
  mode: string
  /** Line number shown to passengers, e.g. "RE11". Null for walking legs. */
  lineCode: string | null
  /** Line name, e.g. "Eidsvoll-Oslo S-Skien". Null for walking legs. */
  lineName: string | null
  fromName: string
  toName: string
  /** Platform or stop letter at the start, e.g. "11". Null if unknown. */
  platform: string | null
  /** Platform or stop letter at the end. Null if unknown. */
  toPlatform: string | null
  /** Length of the leg in metres (for walks: the walking distance). */
  distanceMeters: number
  /** Scheduled departure. */
  aimedDeparture: Date
  /** Departure including real-time delays (equals aimed when there is no real-time data). */
  expectedDeparture: Date
  /** Scheduled arrival. */
  aimedArrival: Date
  expectedArrival: Date
  /** True when the expected times come from real-time data. */
  realtime: boolean
}

/** A complete journey from start to destination, possibly with transfers. */
export interface Trip {
  aimedDeparture: Date
  expectedDeparture: Date
  aimedArrival: Date
  expectedArrival: Date
  legs: Leg[]
}

export interface TripSearchOptions {
  /** Earliest departure. Defaults to now. */
  departAfter?: Date
  /** Most trips to return. Defaults to 6. */
  count?: number
  /**
   * Return every trip departing within this many minutes after `departAfter`
   * (up to `count`). Without it, Entur returns the next `count` trips however
   * far ahead they are.
   */
  searchWindowMinutes?: number
}

/** A stop found by searchStops, e.g. Lillestrøm stasjon. */
export interface StopSearchResult {
  /** The national stop place id, "NSR:StopPlace:...". */
  id: string
  name: string
  /** Town or municipality, e.g. "Lillestrøm". Null if Entur does not say. */
  locality: string | null
  /** Transport modes served here, in our mode names ("rail", "bus", ...). */
  modes: string[]
  latitude: number
  longitude: number
}

export interface StopSearchOptions {
  /** Most results to return. Defaults to 10. */
  maxResults?: number
}

/** Thrown when Entur cannot be reached or answers with an error. */
export class EnturError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EnturError'
  }
}

// ---------------------------------------------------------------------------
// Raw response types: the JSON exactly as Entur sends it. Kept private so the
// rest of the app never depends on Entur's field names.
// ---------------------------------------------------------------------------

interface RawLeg {
  mode: string
  aimedStartTime: string
  expectedStartTime: string
  aimedEndTime: string
  expectedEndTime: string
  realtime: boolean
  distance: number
  fromPlace: { name: string; quay: { publicCode: string | null } | null }
  toPlace: { name: string; quay: { publicCode: string | null } | null }
  line: { publicCode: string | null; name: string | null } | null
}

interface RawTripPattern {
  aimedStartTime: string
  expectedStartTime: string
  aimedEndTime: string
  expectedEndTime: string
  legs: RawLeg[]
}

interface RawResponse {
  data?: { trip: { tripPatterns: RawTripPattern[] } | null }
  errors?: { message: string }[]
}

// The geocoder answers with GeoJSON: a list of "features", one per place found.
interface RawGeocoderResponse {
  features: {
    // GeoJSON puts longitude first: [longitude, latitude].
    geometry: { coordinates: [number, number] }
    properties: {
      id: string
      name: string
      /** "venue" for stops, "address" for street addresses. */
      layer: string
      locality?: string
      category?: string[]
    }
  }[]
}

// Entur's stop categories (from the national stop register) mapped to our mode names.
const CATEGORY_TO_MODE: Record<string, string> = {
  railStation: 'rail',
  metroStation: 'metro',
  onstreetTram: 'tram',
  tramStation: 'tram',
  onstreetBus: 'bus',
  busStation: 'bus',
  coachStation: 'bus',
  ferryStop: 'water',
  ferryPort: 'water',
  harbourPort: 'water',
  airport: 'air',
}

// The order modes are listed in: biggest first, like a departure board.
const MODE_ORDER = ['rail', 'metro', 'tram', 'bus', 'water', 'air']

/** Turns a list of categories (often with repeats) into unique modes in MODE_ORDER. */
function categoriesToModes(categories: string[]): string[] {
  const modes = new Set<string>() // a Set keeps each value once, like Java's HashSet
  for (const category of categories) {
    const mode = CATEGORY_TO_MODE[category]
    if (mode) {
      modes.add(mode)
    }
  }
  return MODE_ORDER.filter((mode) => modes.has(mode))
}

// The GraphQL query. `$from`, `$to` etc. are filled in from `variables` in the request.
const TRIP_QUERY = `
query Trips($from: Location!, $to: Location!, $dateTime: DateTime, $count: Int, $searchWindow: Int) {
  trip(from: $from, to: $to, dateTime: $dateTime, numTripPatterns: $count, searchWindow: $searchWindow) {
    tripPatterns {
      aimedStartTime
      expectedStartTime
      aimedEndTime
      expectedEndTime
      legs {
        mode
        aimedStartTime
        expectedStartTime
        aimedEndTime
        expectedEndTime
        realtime
        distance
        fromPlace { name quay { publicCode } }
        toPlace { name quay { publicCode } }
        line { publicCode name }
      }
    }
  }
}`

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

/**
 * Searches for trips from `from` to `to`, earliest departure first.
 *
 * `fetchFn` is the HTTP function to use. The app passes nothing and gets the
 * browser's `fetch`; tests pass a fake one, like injecting a mock HTTP client.
 */
export async function fetchTrips(
  from: Location,
  to: Location,
  options: TripSearchOptions = {},
  fetchFn: typeof fetch = fetch,
): Promise<Trip[]> {
  const variables = {
    from: toEnturLocation(from),
    to: toEnturLocation(to),
    dateTime: (options.departAfter ?? new Date()).toISOString(),
    count: options.count ?? 6,
    // undefined is left out of the JSON, so Entur then uses its own default.
    searchWindow: options.searchWindowMinutes,
  }

  let response: Response
  try {
    response = await fetchFn(JOURNEY_PLANNER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ET-Client-Name': CLIENT_NAME,
      },
      body: JSON.stringify({ query: TRIP_QUERY, variables }),
    })
  } catch {
    // fetch only throws when there was no answer at all (offline, DNS, CORS).
    throw new EnturError('Kunne ikke nå Entur. Sjekk nettforbindelsen.')
  }

  if (!response.ok) {
    throw new EnturError(`Entur svarte med feil (HTTP ${response.status}).`)
  }

  const json = (await response.json()) as RawResponse
  return parseTripResponse(json)
}

/** Shortest search text worth sending; one letter matches far too much. */
const MIN_SEARCH_LENGTH = 2

/**
 * Finds stops (stations, bus stops, ferry quays) whose name matches `text`,
 * best match first. Meant for a search-as-you-type field. Street addresses are
 * never searched: the app works with stops only.
 */
export async function searchStops(
  text: string,
  options: StopSearchOptions = {},
  fetchFn: typeof fetch = fetch,
): Promise<StopSearchResult[]> {
  const trimmed = text.trim()
  if (trimmed.length < MIN_SEARCH_LENGTH) {
    return []
  }

  // URLSearchParams builds "?text=...&layers=..." with proper escaping of æ, ø, å and spaces.
  const params = new URLSearchParams({
    text: trimmed,
    // "venue" = stops. (The geocoder could also find street addresses, layer "address".)
    layers: 'venue',
    size: String(options.maxResults ?? 10),
    lang: 'no',
  })

  let response: Response
  try {
    response = await fetchFn(`${GEOCODER_URL}?${params}`, {
      headers: { 'ET-Client-Name': CLIENT_NAME },
    })
  } catch {
    throw new EnturError('Kunne ikke nå Entur. Sjekk nettforbindelsen.')
  }

  if (!response.ok) {
    throw new EnturError(`Entur svarte med feil (HTTP ${response.status}).`)
  }

  const json = (await response.json()) as RawGeocoderResponse
  return parseStopSearchResponse(json)
}

/** Turns the geocoder's GeoJSON into StopSearchResults. Exported for tests. */
export function parseStopSearchResponse(json: RawGeocoderResponse): StopSearchResult[] {
  const results: StopSearchResult[] = []
  const seenIds = new Set<string>()

  for (const feature of json.features) {
    const place = feature.properties
    // Only national stop places can be used in trip planning; skip anything
    // else, e.g. a single quay or a point of interest.
    if (!place.id.startsWith('NSR:StopPlace:')) {
      continue
    }
    // The geocoder merges several sources and can list the same place twice.
    if (seenIds.has(place.id)) {
      continue
    }
    seenIds.add(place.id)
    const [longitude, latitude] = feature.geometry.coordinates
    results.push({
      id: place.id,
      name: place.name,
      locality: place.locality ?? null,
      modes: categoriesToModes(place.category ?? []),
      latitude,
      longitude,
    })
  }
  return results
}

/** Converts our Location into the shape Entur's `Location` input type expects. */
export function toEnturLocation(location: Location): object {
  if (location.kind === 'stop') {
    return { place: location.stopPlaceId }
  }
  return { coordinates: { latitude: location.latitude, longitude: location.longitude } }
}

/**
 * Turns Entur's JSON into our Trip objects. Exported so it can be tested
 * without any network calls.
 */
export function parseTripResponse(json: RawResponse): Trip[] {
  // GraphQL reports errors in the body, often with HTTP 200, so check both.
  if (json.errors && json.errors.length > 0) {
    throw new EnturError(`Entur-feil: ${json.errors[0].message}`)
  }
  const patterns = json.data?.trip?.tripPatterns ?? []
  return patterns.map(parseTrip)
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function parseTrip(raw: RawTripPattern): Trip {
  return {
    aimedDeparture: new Date(raw.aimedStartTime),
    expectedDeparture: new Date(raw.expectedStartTime),
    aimedArrival: new Date(raw.aimedEndTime),
    expectedArrival: new Date(raw.expectedEndTime),
    legs: raw.legs.map(parseLeg),
  }
}

function parseLeg(raw: RawLeg): Leg {
  return {
    mode: raw.mode,
    // `?.` stops and gives undefined if `line` is null; `?? null` turns that into null.
    lineCode: raw.line?.publicCode ?? null,
    lineName: raw.line?.name ?? null,
    fromName: raw.fromPlace.name,
    toName: raw.toPlace.name,
    platform: platformCode(raw.fromPlace.quay),
    toPlatform: platformCode(raw.toPlace.quay),
    distanceMeters: raw.distance,
    aimedDeparture: new Date(raw.aimedStartTime),
    expectedDeparture: new Date(raw.expectedStartTime),
    aimedArrival: new Date(raw.aimedEndTime),
    expectedArrival: new Date(raw.expectedEndTime),
    realtime: raw.realtime,
  }
}

/** A stop's platform code, or null when there is none. Entur sometimes sends "" for "none". */
function platformCode(quay: { publicCode: string | null } | null): string | null {
  const code = quay?.publicCode ?? ''
  return code === '' ? null : code
}
