<script lang="ts">
  import { onMount } from 'svelte'
  import RouteBar from './lib/components/RouteBar.svelte'
  import SettingsButton from './lib/components/SettingsButton.svelte'
  import SettingsPage from './lib/components/SettingsPage.svelte'
  import TripCard from './lib/components/TripCard.svelte'
  import TripRow from './lib/components/TripRow.svelte'
  import { chooseDirection, directionNote, sameRoute, shouldChooseDirection } from './lib/autoDirection'
  import { EnturError, fetchTrips, type Trip } from './lib/entur'
  import { GeolocationError, getPositionIfAllowed } from './lib/geolocation'
  import {
    addRecentPlace,
    choosePlace,
    flipRoute,
    loadAutoDirectionByLocation,
    loadLastHiddenAt,
    loadLastManualChangeAt,
    loadRecentPlaces,
    loadRoute,
    loadSavedPlaces,
    migrateOldStorageKeys,
    placeLabel,
    placeToLocation,
    saveAutoDirectionByLocation,
    saveLastHiddenAt,
    saveLastManualChangeAt,
    saveRecentPlaces,
    saveRoute,
    saveSavedPlaces,
    savedPlaceShortcuts,
    type FixedPlace,
    type PlaceChoice,
    type Route,
    type RouteSide,
    type SavedPlaces,
    type StopChoice,
  } from './lib/settings'
  import { sortByArrival, upcomingTrips } from './lib/trips'

  const REFRESH_EVERY_MS = 60_000 // fetch fresh real-time data once a minute
  const CLOCK_TICK_MS = 15_000 // update "om X min" texts this often

  // Read once, when the app starts. First move any data saved under the app's old name.
  migrateOldStorageKeys()
  const savedRoute = loadRoute()

  // $state marks variables the UI depends on: changing them updates the screen.
  let route = $state<Route>(savedRoute)
  let recent = $state<StopChoice[]>(loadRecentPlaces())
  let savedPlaces = $state<SavedPlaces>(loadSavedPlaces())
  let autoDirectionByLocation = $state(loadAutoDirectionByLocation())
  // Explains an automatic change of direction, e.g. "Du er på jobb, så turen går hjem."
  let autoNote = $state<string | null>(null)
  // Which screen is shown: the trips, or the settings page. No router needed for two screens.
  let showSettings = $state(false)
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
  const shortcuts = $derived(savedPlaceShortcuts(savedPlaces))
  // The trip card holds the settings button; without the card, show the button on its own.
  const showingTripCard = $derived(isComplete(route) && !loading && fastest !== undefined)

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

  /** Notes that the user chose the route by hand, so it isn't changed automatically for a while. */
  function markManualChange() {
    saveLastManualChangeAt(new Date())
    autoNote = null
  }

  function onPlaceChange(side: RouteSide, place: PlaceChoice) {
    markManualChange()
    recent = addRecentPlace(recent, place)
    saveRecentPlaces(recent)
    useRoute(choosePlace(route, side, place))
  }

  function onFlip() {
    markManualChange()
    useRoute(flipRoute(route))
  }

  /**
   * On opening the app (or returning to it after a break): picks home -> work or
   * work -> home, if the rules in autoDirection.ts say it's a good moment. Uses the
   * position only if the user turned that on and permission is already granted,
   * so it never shows a prompt; otherwise it goes by the clock.
   */
  async function chooseDirectionIfDue() {
    const due = shouldChooseDirection({
      now: new Date(),
      lastHiddenAt: loadLastHiddenAt(),
      lastManualChangeAt: loadLastManualChangeAt(),
      route,
      savedPlaces,
    })
    if (!due) {
      return
    }
    const position = autoDirectionByLocation ? await getPositionIfAllowed() : null
    const choice = chooseDirection(savedPlaces, new Date(), position)
    if (choice === null || sameRoute(choice.route, route)) {
      return // nothing to change (e.g. far from both, or already the right way)
    }
    autoNote = directionNote(choice.reason)
    route = choice.route
    saveRoute(route)
    trips = []
    errorMessage = null
    loading = true
  }

  function openSettings() {
    showSettings = true
  }

  function onAutoDirectionChange(enabled: boolean) {
    autoDirectionByLocation = enabled
    saveAutoDirectionByLocation(enabled)
  }

  /** Runs when the app opens, and each time it comes back on screen. */
  async function onAppShown() {
    await chooseDirectionIfDue()
    loadTrips()
  }

  function onSavedPlaceChange(key: 'home' | 'work', place: FixedPlace | null) {
    // { ...savedPlaces, home: place } copies the object with one field replaced.
    savedPlaces = key === 'home' ? { ...savedPlaces, home: place } : { ...savedPlaces, work: place }
    saveSavedPlaces(savedPlaces)
  }

  // When the app comes back to the screen (e.g. reopened from the home screen),
  // fetch at once instead of showing minutes-old data. When it is put away,
  // remember the time, so we know how long the break was.
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') {
      onAppShown()
    } else {
      saveLastHiddenAt(new Date())
    }
  }

  // onMount runs once when the component first appears. The function it returns
  // runs when the component is removed, like a finally/close() for the timers.
  onMount(() => {
    onAppShown()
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
  {#if showSettings}
    <SettingsPage
      {savedPlaces}
      {recent}
      onchange={onSavedPlaceChange}
      {autoDirectionByLocation}
      onautodirectionchange={onAutoDirectionChange}
      onclose={() => (showSettings = false)}
    />
  {:else}
    <RouteBar {route} {recent} {shortcuts} onchange={onPlaceChange} onflip={onFlip} />

    {#if autoNote}
      <p class="auto-note">{autoNote}</p>
    {/if}

    {#if !showingTripCard}
      <div class="settings-row"><SettingsButton onclick={openSettings} /></div>
    {/if}

    {#if route.from === null}
      <p class="status">Velg hvor du reiser fra: et stoppested, eller din posisjon.</p>
    {:else if route.to === null}
      <p class="status">Velg hvor du skal i feltet «Til».</p>
    {:else if loading}
      <p class="status">Henter reiser …</p>
    {:else if fastest}
      <TripCard from={fromName} to={toName} trip={fastest} {now} onsettings={openSettings} />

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
  {/if}
</main>

<style>
  main {
    max-width: 32rem;
    margin: 0 auto;
    /* calc(...) adds the iPhone's notch/status-bar height to the normal padding. */
    padding: calc(env(safe-area-inset-top) + 1rem) 1rem calc(env(safe-area-inset-bottom) + 1rem);
  }

  /* Used when there is no trip card to hold the settings button. */
  .settings-row {
    display: flex;
    justify-content: flex-end; /* button on the right */
  }

  .auto-note {
    margin: -0.5rem 0 1rem;
    color: var(--muted);
    font-size: 0.8125rem;
    text-align: center;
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
