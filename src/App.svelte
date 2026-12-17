<script lang="ts">
  import { onMount } from 'svelte'
  import StartPicker from './lib/components/StartPicker.svelte'
  import TripCard from './lib/components/TripCard.svelte'
  import TripRow from './lib/components/TripRow.svelte'
  import { EnturError, fetchTrips, type Location, type Trip } from './lib/entur'
  import { GeolocationError } from './lib/geolocation'
  import {
    loadStartPoint,
    saveStartPoint,
    startPointLabel,
    startPointToLocation,
    type StartPoint,
  } from './lib/settings'
  import { sortByArrival, upcomingTrips } from './lib/trips'

  // Fixed destination until it can be chosen too. Id comes from Entur's stop search.
  const TO_NAME = 'Lillestrøm'
  const TO: Location = { kind: 'stop', stopPlaceId: 'NSR:StopPlace:62339' }

  const REFRESH_EVERY_MS = 60_000 // fetch fresh real-time data once a minute
  const CLOCK_TICK_MS = 15_000 // update "om X min" texts this often

  // $state marks variables the UI depends on: changing them updates the screen.
  const savedStart = loadStartPoint() // read once, when the app starts
  let startPoint = $state<StartPoint | null>(savedStart)
  let trips = $state<Trip[]>([])
  let loading = $state(savedStart !== null) // nothing to load until a start is chosen
  let errorMessage = $state<string | null>(null)
  let now = $state(new Date())

  // Trips not yet departed, best (earliest arrival) first. Recomputed when trips or now change.
  const visibleTrips = $derived(sortByArrival(upcomingTrips(trips, now)))
  const fastest = $derived(visibleTrips[0])
  const laterTrips = $derived(visibleTrips.slice(1))
  const fromName = $derived(startPoint ? startPointLabel(startPoint) : '')

  // Counts loads, so an answer for an old start point can't replace a newer one
  // (e.g. the user picks a new stop while the previous search is still running).
  let latestLoadId = 0

  async function loadTrips() {
    if (startPoint === null) {
      return
    }
    latestLoadId += 1
    const loadId = latestLoadId
    try {
      const from = await startPointToLocation(startPoint)
      const found = await fetchTrips(from, TO, { count: 8 })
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

  function onStartChange(newStart: StartPoint) {
    startPoint = newStart
    saveStartPoint(newStart)
    // Clear the old trips: they belong to the previous start point.
    trips = []
    errorMessage = null
    loading = true
    loadTrips()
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
  <StartPicker value={startPoint} onchange={onStartChange} />

  {#if startPoint === null}
    <p class="status">Velg hvor du reiser fra i feltet over: et stoppested, eller din posisjon.</p>
  {:else if loading}
    <p class="status">Henter reiser …</p>
  {:else if fastest}
    <TripCard from={fromName} to={TO_NAME} trip={fastest} {now} />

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
    <p class="status">Fant ingen reiser fra {fromName} til {TO_NAME}.</p>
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
