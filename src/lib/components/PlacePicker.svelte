<script lang="ts">
  // Search field for choosing a place: one end of the route ("Fra"/"Til"), or a
  // saved place on the settings page ("Hjem"/"Jobb"). Offers a stop found by
  // name, a shortcut (Hjem/Jobb), a recently used stop, or the current location.
  import { EnturError, searchPlaces, type PlaceSearchResult } from '../entur'
  import {
    placeFromSearchResult,
    placeLabel,
    type PlaceChoice,
    type PlaceShortcut,
    type StopChoice,
  } from '../settings'
  import { describePlace } from '../trips'

  interface Props {
    /** Short text in front of the field: "Fra" or "Til". */
    label: string
    /** Shown in the empty field before anything is chosen. */
    placeholder: string
    /** The current choice, or null if the user has not chosen yet. */
    value: PlaceChoice | null
    /** Recently used stops to offer before the user types anything. */
    recent: StopChoice[]
    /** Called when the user picks something. A callback prop, like a listener interface. */
    onchange: (place: PlaceChoice) => void
    /** Called when searching starts (true) and ends (false). Optional: `?` means it may be left out. */
    oneditingchange?: (editing: boolean) => void
    /** Ready-made choices shown first, e.g. "🏠 Hjem". */
    shortcuts?: PlaceShortcut[]
    /** Offer "📍 Min posisjon". */
    allowCurrentLocation?: boolean
    /** Find street addresses too, not only stops. */
    includeAddresses?: boolean
  }

  // `= ...` after a name gives the default used when the parent leaves that prop out.
  let {
    label,
    placeholder,
    value,
    recent,
    onchange,
    oneditingchange,
    shortcuts = [],
    allowCurrentLocation = true,
    includeAddresses = false,
  }: Props = $props()

  // Wait this long after the last keystroke before searching, so typing
  // "lillestrøm" sends one request instead of ten.
  const SEARCH_DELAY_MS = 250

  let editing = $state(false)
  let query = $state('')
  let results = $state<PlaceSearchResult[]>([])
  let searching = $state(false)
  let searchError = $state<string | null>(null)
  // bind:this (in the markup) puts the <input> element here, so we can call blur() on it.
  let input = $state<HTMLInputElement>()
  // The whole picker (field + list), to tell taps inside it from taps elsewhere.
  let pickerElement = $state<HTMLDivElement>()

  // Plain variables (no $state): the screen never shows them, so no reactivity is needed.
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let latestSearchId = 0

  // When not editing, the field shows the current choice instead of the search text.
  const shownText = $derived(editing ? query : value ? placeLabel(value) : '')
  // Shortcuts and recent stops are shown until the user starts typing; then
  // search results take over.
  const queryIsEmpty = $derived(query.trim().length === 0)
  const showRecent = $derived(queryIsEmpty && recent.length > 0)
  // Before typing, with no current location, shortcuts or recent stops to offer,
  // the list would be empty, so it shows a hint instead.
  const showTypeHint = $derived(
    queryIsEmpty && !allowCurrentLocation && shortcuts.length === 0 && !showRecent,
  )
  const searchPlaceholder = $derived(
    includeAddresses ? 'Søk etter adresse eller stoppested' : 'Søk etter stoppested',
  )
  const showNoResults = $derived(
    query.trim().length >= 2 && !searching && !searchError && results.length === 0,
  )

  function startEditing() {
    if (editing) {
      return // e.g. focusing again after the keyboard was closed: keep the search
    }
    editing = true
    query = ''
    results = []
    searchError = null
    oneditingchange?.(true) // `?.()` calls it only if it was given
  }

  function stopEditing() {
    editing = false
    clearTimeout(searchTimer)
    input?.blur() // closes the keyboard on the phone
    oneditingchange?.(false)
  }

  function onInput(text: string) {
    query = text
    clearTimeout(searchTimer)
    if (text.trim() === '') {
      // Field emptied: drop old results so the recent stops show again.
      latestSearchId += 1 // makes any search still on its way be ignored
      results = []
      searching = false
      searchError = null
      return
    }
    searchTimer = setTimeout(() => runSearch(text), SEARCH_DELAY_MS)
  }

  async function runSearch(text: string) {
    // Answers can arrive out of order. Each search gets a number, and only the
    // newest search may update the list, so a slow old answer can't overwrite it.
    latestSearchId += 1
    const searchId = latestSearchId
    searching = true
    try {
      const found = await searchPlaces(text, { includeAddresses })
      if (searchId === latestSearchId) {
        results = found
        searchError = null
      }
    } catch (error) {
      if (searchId === latestSearchId) {
        searchError = error instanceof EnturError ? error.message : 'Søket feilet.'
      }
    } finally {
      if (searchId === latestSearchId) {
        searching = false
      }
    }
  }

  // While searching, a tap anywhere outside this picker (the other field, a trip
  // card, ...) closes the search, so two lists can never be open at once.
  // $effect re-runs when `editing` changes; the function it returns removes the
  // listener again, like unregistering an event listener in Java.
  $effect(() => {
    if (!editing) {
      return
    }
    function onPointerDown(event: PointerEvent) {
      if (pickerElement && !pickerElement.contains(event.target as Node)) {
        stopEditing()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  })

  function choose(place: PlaceChoice) {
    onchange(place)
    stopEditing()
  }

  function chooseResult(result: PlaceSearchResult) {
    choose(placeFromSearchResult(result))
  }
</script>

<div class="picker" bind:this={pickerElement}>
  <div class="bar-row">
    <!-- A <label> around the input: tapping "Fra"/"Til" also focuses the field. -->
    <label class="bar">
      <span class="prefix">{label}</span>
      <input
        bind:this={input}
        type="search"
        value={shownText}
        placeholder={editing ? searchPlaceholder : placeholder}
        autocomplete="off"
        enterkeyhint="search"
        onfocus={startEditing}
        oninput={(event) => onInput(event.currentTarget.value)}
        onkeydown={(event) => {
          if (event.key === 'Escape') stopEditing()
        }}
      />
    </label>
    {#if editing}
      <button class="cancel" onclick={stopEditing}>Avbryt</button>
    {/if}
  </div>

  {#if editing}
    <!-- Shown on top of the page content, below the bar. -->
    <ul class="results">
      {#if allowCurrentLocation}
        <li>
          <button onclick={() => choose({ kind: 'currentLocation' })}>
            <span class="name">📍 Min posisjon</span>
            <span class="meta">Bruk der du er nå</span>
          </button>
        </li>
      {/if}
      {#if queryIsEmpty}
        {#each shortcuts as shortcut (shortcut.label)}
          <li>
            <button onclick={() => choose(shortcut.place)}>
              <span class="name">{shortcut.icon} {shortcut.label}</span>
              <span class="meta">{placeLabel(shortcut.place)}</span>
            </button>
          </li>
        {/each}
      {/if}
      {#if showRecent}
        <li class="section">Nylig brukt</li>
        {#each recent as stop (stop.stopPlaceId)}
          <li>
            <button onclick={() => choose(stop)}>
              <span class="name">🕘 {stop.name}</span>
            </button>
          </li>
        {/each}
      {/if}
      <!-- (result.id) is a key: it tells Svelte which row is which when the list changes. -->
      {#each results as result (result.id)}
        <li>
          <button onclick={() => chooseResult(result)}>
            <span class="name">{result.name}</span>
            <span class="meta">{describePlace(result)}</span>
          </button>
        </li>
      {/each}
      {#if showTypeHint}
        <li class="status">Skriv for å søke.</li>
      {:else if searching}
        <li class="status">Søker …</li>
      {:else if searchError}
        <li class="status error">{searchError}</li>
      {:else if showNoResults}
        <li class="status">{includeAddresses ? 'Fant ingen steder.' : 'Fant ingen stoppesteder.'}</li>
      {/if}
    </ul>
  {/if}
</div>

<style>
  .picker {
    /* The results list is positioned relative to this box. */
    position: relative;
  }

  .bar-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .bar {
    flex: 1; /* take all the width the cancel button doesn't need */
    display: flex;
    align-items: center;
    gap: 0.5rem;
    /* var(--name, fallback): a parent can set --bar-padding-right to keep room for
       something drawn on top of the field (RouteBar's flip button). */
    padding: 0 var(--bar-padding-right, 0.875rem) 0 0.875rem;
    background: var(--surface);
    border-radius: 0.875rem;
  }

  .prefix {
    color: var(--muted);
    font-size: 0.875rem;
  }

  input {
    flex: 1;
    min-width: 0; /* lets the field shrink instead of overflowing on narrow screens */
    padding: 0.75rem 0;
    border: none;
    outline: none;
    background: transparent;
    color: var(--text);
    /* 16px or more: smaller text makes iOS Safari zoom in when the field is focused. */
    font: inherit;
    font-size: 1rem;
    font-weight: 600;
  }

  input::placeholder {
    color: var(--muted);
    font-weight: 400;
  }

  .cancel {
    border: none;
    background: none;
    color: var(--accent);
    font: inherit;
    padding: 0.5rem 0;
  }

  .results {
    /* Lift the list out of the normal flow so it covers the trips below. */
    position: absolute;
    top: calc(100% + 0.375rem);
    left: 0;
    right: 0;
    z-index: 10; /* draw above the trip cards */
    max-height: 60vh; /* at most 60% of the screen height, then scroll */
    overflow-y: auto;
    margin: 0;
    padding: 0.375rem;
    list-style: none;
    background: var(--surface);
    border-radius: 0.875rem;
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.5);
  }

  .results button {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 100%;
    padding: 0.625rem 0.75rem;
    border: none;
    border-radius: 0.625rem;
    background: none;
    color: var(--text);
    font: inherit;
    text-align: left;
  }

  /* :active = while the finger is on it, so taps get visible feedback. */
  .results button:active {
    background: rgb(255 255 255 / 0.08);
  }

  .name {
    font-weight: 600;
  }

  .meta {
    color: var(--muted);
    font-size: 0.8125rem;
  }

  /* Small heading above the recently used stops. */
  .section {
    padding: 0.625rem 0.75rem 0.25rem;
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .status {
    padding: 0.625rem 0.75rem;
    color: var(--muted);
    font-size: 0.875rem;
  }

  .error {
    color: var(--warning);
  }
</style>
