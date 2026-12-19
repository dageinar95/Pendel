<script lang="ts">
  import { onMount } from 'svelte'
  import DepartureList from './lib/components/DepartureList.svelte'
  import RouteBar from './lib/components/RouteBar.svelte'
  import SettingsButton from './lib/components/SettingsButton.svelte'
  import SettingsPage from './lib/components/SettingsPage.svelte'
  import {
    chooseDirection,
    directionNote,
    sameRoute,
    shouldChooseDirection,
    type DirectionChoice,
  } from './lib/autoDirection'
  import {
    addMinutes,
    applyRefresh,
    MAX_EMPTY_PAGES_IN_A_ROW,
    mergeTrips,
    PAGE_MINUTES,
    refreshWindowMinutes,
    selectedIndexFor,
    shouldLoadMore,
    shouldResetSelection,
    tripKey,
    TRIPS_PER_PAGE,
  } from './lib/departures'
  import { EnturError, fetchTrips, type Trip } from './lib/entur'
  import { getPositionIfAllowed } from './lib/geolocation'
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
    stopToLocation,
    saveAutoDirectionByLocation,
    saveLastHiddenAt,
    saveLastManualChangeAt,
    saveRecentPlaces,
    saveRoute,
    saveSavedPlaces,
    savedPlaceShortcuts,
    type Route,
    type RouteSide,
    type SavedPlaces,
    type StopChoice,
  } from './lib/settings'
  import { sortByDeparture, upcomingTrips } from './lib/trips'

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
  // The departure shown as the main card, by tripKey. Null means the first one.
  let selectedKey = $state<string | null>(null)

  // Trips not yet departed, earliest departure first. Recomputed when trips or now change.
  const visibleTrips = $derived(sortByDeparture(upcomingTrips(trips, now)))
  const selectedIndex = $derived(selectedIndexFor(visibleTrips, selectedKey))
  // `?.` gives undefined instead of failing when the side is null; `?? ''` turns that into ''.
  const fromName = $derived(route.from?.name ?? '')
  const toName = $derived(route.to?.name ?? '')
  const shortcuts = $derived(savedPlaceShortcuts(savedPlaces))
  // The trip card holds the settings button; without the card, show the button on its own.
  const showingTripCard = $derived(isComplete(route) && !loading && visibleTrips.length > 0)

  /** True when both from and to are chosen, so trips can be searched. */
  function isComplete(r: Route): boolean {
    return r.from !== null && r.to !== null
  }

  // Plain variables (no $state): they steer loading, but the screen never shows them.
  // Counts refreshes, so only the newest one may update the list.
  let latestLoadId = 0
  // Goes up whenever the route changes, so answers for the old route are thrown away.
  let routeVersion = 0
  // Departures before this time are loaded. Null until the first load.
  let loadedUntil: Date | null = null
  let loadingMore = false

  /**
   * Refreshes everything loaded so far (from now until loadedUntil, at least an
   * hour) with fresh real-time data, in one request. Runs on start, every
   * minute, and when the app comes back on screen.
   */
  async function loadTrips() {
    // Copy the two ends now; `route` may change while we wait for answers.
    const { from, to } = route
    if (from === null || to === null) {
      return
    }
    latestLoadId += 1
    const loadId = latestLoadId
    const version = routeVersion
    const start = new Date()
    const windowMinutes = refreshWindowMinutes(start, loadedUntil)
    const pages = Math.ceil(windowMinutes / PAGE_MINUTES)
    let succeeded = false
    try {
      const found = await fetchTrips(stopToLocation(from), stopToLocation(to), {
        departAfter: start,
        searchWindowMinutes: windowMinutes,
        count: TRIPS_PER_PAGE * pages,
      })
      if (loadId === latestLoadId && version === routeVersion) {
        const refreshedUntil = addMinutes(start, windowMinutes)
        trips = applyRefresh(trips, found, refreshedUntil)
        if (loadedUntil === null || refreshedUntil > loadedUntil) {
          loadedUntil = refreshedUntil
        }
        errorMessage = null
        succeeded = true
      }
    } catch (error) {
      if (loadId === latestLoadId && version === routeVersion) {
        errorMessage = error instanceof EnturError ? error.message : 'Noe gikk galt.'
      }
    } finally {
      if (loadId === latestLoadId && version === routeVersion) {
        loading = false
        now = new Date()
      }
    }
    if (succeeded) {
      loadMoreIfNeeded() // e.g. the first hour had only a few departures
    }
  }

  /**
   * Loads the next hour of departures, and keeps going while few are left after
   * the selected one: an hour can be empty (e.g. at night), so it skips ahead,
   * but gives up after MAX_EMPTY_PAGES_IN_A_ROW empty hours.
   */
  async function loadMoreIfNeeded() {
    const { from, to } = route
    if (loadingMore || loadedUntil === null || from === null || to === null) {
      return
    }
    const version = routeVersion
    loadingMore = true
    let emptyPagesInARow = 0
    try {
      while (
        version === routeVersion &&
        loadedUntil !== null &&
        shouldLoadMore(selectedIndex, visibleTrips.length) &&
        emptyPagesInARow < MAX_EMPTY_PAGES_IN_A_ROW
      ) {
        const pageStart: Date = loadedUntil
        const found = await fetchTrips(stopToLocation(from), stopToLocation(to), {
          departAfter: pageStart,
          searchWindowMinutes: PAGE_MINUTES,
          count: TRIPS_PER_PAGE,
        })
        if (version !== routeVersion) {
          return // the route changed while we waited; this page is for the old one
        }
        trips = mergeTrips(trips, found)
        loadedUntil = addMinutes(pageStart, PAGE_MINUTES)
        emptyPagesInARow = found.length === 0 ? emptyPagesInARow + 1 : 0
      }
    } catch {
      // Quietly stop: the next scroll or the minute refresh tries again.
    } finally {
      loadingMore = false
    }
  }

  /** Forgets the loaded departures and the selection, e.g. when the route changes. */
  function resetDepartures() {
    routeVersion += 1
    trips = []
    loadedUntil = null
    selectedKey = null
    errorMessage = null
  }

  /** Called when the user moves to another departure in the list. */
  function onSelect(index: number) {
    selectedKey = tripKey(visibleTrips[index])
    loadMoreIfNeeded()
  }

  /** Saves a new route and loads trips for it, dropping the old route's trips. */
  function useRoute(newRoute: Route) {
    route = newRoute
    saveRoute(newRoute)
    resetDepartures()
    loading = isComplete(newRoute)
    loadTrips()
  }

  /** Notes that the user chose the route by hand, so it isn't changed automatically for a while. */
  function markManualChange() {
    saveLastManualChangeAt(new Date())
    autoNote = null
  }

  function onPlaceChange(side: RouteSide, place: StopChoice) {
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
   * Step 1 on opening the app (or returning after a break): picks home -> work or
   * work -> home by the clock, at once, if the rules in autoDirection.ts say it's
   * a good moment. Returns whether it is due, i.e. whether step 2 should run.
   */
  function chooseDirectionByClockIfDue(): boolean {
    if (!isDirectionChoiceDue()) {
      return false
    }
    applyAutoChoice(chooseDirection(savedPlaces, new Date(), null))
    return true
  }

  /**
   * Step 2, in the background: once the position is ready, corrects the clock's
   * choice if the user is near home or work. Uses the position only if the user
   * turned that on and permission is already granted, so it never shows a prompt.
   */
  async function refineDirectionByLocation() {
    if (!autoDirectionByLocation) {
      return
    }
    const position = await getPositionIfAllowed()
    // Finding the position can take seconds. Check again, so a route the user
    // chose by hand meanwhile is not overwritten.
    if (position === null || !isDirectionChoiceDue()) {
      return
    }
    if (applyAutoChoice(chooseDirection(savedPlaces, new Date(), position))) {
      loadTrips() // the route changed: load trips for the new one
    }
  }

  /**
   * Switches to an automatically chosen route and explains why. Returns false
   * (and changes nothing) when there is no choice or the route is already right.
   */
  function applyAutoChoice(choice: DirectionChoice | null): boolean {
    if (choice === null || sameRoute(choice.route, route)) {
      return false
    }
    autoNote = directionNote(choice.reason)
    route = choice.route
    saveRoute(route)
    resetDepartures()
    loading = true
    return true
  }

  /** Whether the rules in autoDirection.ts allow choosing the direction right now. */
  function isDirectionChoiceDue(): boolean {
    return shouldChooseDirection({
      now: new Date(),
      lastHiddenAt: loadLastHiddenAt(),
      lastManualChangeAt: loadLastManualChangeAt(),
      route,
      savedPlaces,
    })
  }

  function openSettings() {
    showSettings = true
  }

  function onAutoDirectionChange(enabled: boolean) {
    autoDirectionByLocation = enabled
    saveAutoDirectionByLocation(enabled)
  }

  /** Runs when the app opens, and each time it comes back on screen. */
  function onAppShown() {
    const directionDue = chooseDirectionByClockIfDue()
    // After a long break, go back to the first departure: that's what you want on
    // opening. After a short one, keep the departure the user was looking at.
    // (If it has departed meanwhile, selectedIndexFor falls back to the first.)
    if (shouldResetSelection(new Date(), loadLastHiddenAt())) {
      selectedKey = null
    }
    loadTrips()
    if (directionDue) {
      refineDirectionByLocation() // not awaited: runs while the trips load
    }
  }

  function onSavedPlaceChange(key: 'home' | 'work', place: StopChoice | null) {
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

<!-- class:fill={...} adds the class "fill" while the trips are shown (not on the settings page). -->
<main class:fill={!showSettings}>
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
      <p class="status">Velg stoppestedet du reiser fra.</p>
    {:else if route.to === null}
      <p class="status">Velg stoppestedet du skal til i feltet «Til».</p>
    {:else if loading}
      <p class="status">Henter reiser …</p>
    {:else if visibleTrips.length > 0}
      {#if errorMessage}
        <!-- Old trips are still shown; just say that the refresh failed. -->
        <p class="status error">{errorMessage}</p>
      {/if}
      <DepartureList
        trips={visibleTrips}
        {selectedIndex}
        {now}
        from={fromName}
        to={toName}
        onselect={onSelect}
        onsettings={openSettings}
      />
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
    box-sizing: border-box; /* the padding counts inside the height below, not on top of it */
  }

  /* With trips shown, the page is exactly one screen tall, and the departure list
     fills what the fields above leave over. dvh = the visible height, which on
     iPhone changes as Safari's toolbars show and hide. */
  main.fill {
    display: flex;
    flex-direction: column;
    height: 100dvh;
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
