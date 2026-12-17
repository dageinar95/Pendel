<script lang="ts">
  import { onMount } from 'svelte'
  import RouteBar from './lib/components/RouteBar.svelte'
  import TripCard from './lib/components/TripCard.svelte'
  import TripRow from './lib/components/TripRow.svelte'
  import { EnturError, fetchTrips, type Trip } from './lib/entur'
  import { GeolocationError } from './lib/geolocation'
  import {
    addRecentPlace,
    choosePlace,
    flipRoute,
    loadRecentPlaces,
    loadRoute,
    placeLabel,
    placeToLocation,
    saveRecentPlaces,
    saveRoute,
    type PlaceChoice,
    type Route,
    type RouteSide,
    type StopChoice,
  } from './lib/settings'
  import { sortByArrival, upcomingTrips } from './lib/trips'

  const REFRESH_EVERY_MS = 60_000 // fetch fresh real-time data once a minute
  const CLOCK_TICK_MS = 15_000 // update "om X min" texts this often

  // Read once, when the app starts.
  const savedRoute = loadRoute()

  // $state marks variables the UI depends on: changing them updates the screen.
  let route = $state<Route>(savedRoute)
  let recent = $state<StopChoice[]>(loadRecentPlaces())
  let trips = $state<Trip[]>([])
  let loading = $state(isComplete(savedRoute)) // nothing to load until both ends are chosen
  let errorMessage = $state<string | null>(null)
  let now = $state(new Date())

  // Trips not yet departed, best (earliest arrival) first. Recomputed when trips or now change.
  const visibleTrips = $derived(sortByArrival(upcomingTrips(trips, now)))
  const fastest = $derived(visibleTrips[0])
  const laterTrips = $derived(visibleTrips.slice(1))
  const fromName = $derived(route.from ? placeLabel(route.from) : '')
  const toName = $derived(route.to ? placeLabel(route.to) : '')

  /** True when both from and to are chosen, so trips can be searched. */
  function isComplete(r: Route): boolean {
    return r.from !== null && r.to !== null
  }

  // Counts loads, so an answer for an old route can't replace a newer one
  // (e.g. the user picks a new stop while the previous search is still running).
  let latestLoadId = 0

  async function loadTrips() {
    // Copy the two ends now; `route` may change while we wait for answers.
    const { from, to } = route
    if (from === null || to === null) {
      return
    }
    latestLoadId += 1
    const loadId = latestLoadId
    try {
      const fromLocation = await placeToLocation(from)
      const toLocation = await placeToLocation(to)
      const found = await fetchTrips(fromLocation, toLocation, { count: 8 })
      if (loadId === latestLoadId) {
        trips = found
        errorMessage = null
      }
    } catch (error) {
      if (loadId === latestLoadId) {
        errorMessage =
          error instanceof EnturError || error instanceof GeolocationError
            ? error.message
            : 'Noe gikk galt.'
      }
    } finally {
      if (loadId === latestLoadId) {
        loading = false
        now = new Date()
      }
    }
  }

  /** Saves a new route and loads trips for it, dropping the old route's trips. */
  function useRoute(newRoute: Route) {
    route = newRoute
    saveRoute(newRoute)
    trips = []
    errorMessage = null
    loading = isComplete(newRoute)
    loadTrips()
  }

  function onPlaceChange(side: RouteSide, place: PlaceChoice) {
    recent = addRecentPlace(recent, place)
    saveRecentPlaces(recent)
    useRoute(choosePlace(route, side, place))
  }

  function onFlip() {
    useRoute(flipRoute(route))
  }

  // When the app comes back to the screen (e.g. reopened from the home screen),
  // fetch at once instead of showing minutes-old data.
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') {
      loadTrips()
    }
  }

  // onMount runs once when the component first appears. The function it returns
  // runs when the component is removed, like a finally/close() for the timers.
  onMount(() => {
    loadTrips()
    const refreshTimer = setInterval(loadTrips, REFRESH_EVERY_MS)
    const clockTimer = setInterval(() => (now = new Date()), CLOCK_TICK_MS)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearInterval(refreshTimer)
      clearInterval(clockTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  })
</script>

<main>
  <RouteBar {route} {recent} onchange={onPlaceChange} onflip={onFlip} />

  {#if route.from === null}
    <p class="status">Velg hvor du reiser fra: et stoppested, eller din posisjon.</p>
  {:else if route.to === null}
    <p class="status">Velg hvor du skal i feltet «Til».</p>
  {:else if loading}
    <p class="status">Henter reiser …</p>
  {:else if fastest}
    <TripCard from={fromName} to={toName} trip={fastest} {now} />

    {#if errorMessage}
      <!-- Old trips are still shown; just say that the refresh failed. -->
      <p class="status error">{errorMessage}</p>
    {/if}

    {#if laterTrips.length > 0}
      <h2>Senere avganger</h2>
      <ul class="later">
        {#each laterTrips as trip}
          <TripRow {trip} {now} />
        {/each}
      </ul>
    {/if}
  {:else if errorMessage}
    <p class="status error">{errorMessage}</p>
    <button onclick={loadTrips}>Prøv igjen</button>
  {:else}
    <p class="status">Fant ingen reiser fra {fromName} til {toName}.</p>
  {/if}
</main>

<style>
  main {
    max-width: 32rem;
    margin: 0 auto;
    /* calc(...) adds the iPhone's notch/status-bar height to the normal padding. */
    padding: calc(env(safe-area-inset-top) + 1rem) 1rem calc(env(safe-area-inset-bottom) + 1rem);
  }

  h2 {
    margin: 1.5rem 0 0.75rem;
    font-size: 0.875rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }

  .later {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .status {
    color: var(--muted);
    text-align: center;
  }

  .error {
    color: var(--warning);
  }

  button {
    display: block;
    margin: 1rem auto;
    padding: 0.625rem 1.25rem;
    border: none;
    border-radius: 0.75rem;
    background: var(--surface);
    color: var(--text);
    font: inherit;
  }
</style>
