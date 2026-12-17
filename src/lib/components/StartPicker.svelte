<script lang="ts">
  // Search bar at the top of the screen for choosing where trips start:
  // a stop found by name, or the phone's current location.
  import { EnturError, searchStops, type StopSearchResult } from '../entur'
  import { startPointLabel, type StartPoint } from '../settings'
  import { describeStop } from '../trips'

  interface Props {
    /** The current choice, or null if the user has not chosen yet. */
    value: StartPoint | null
    /** Called when the user picks something. A callback prop, like a listener interface. */
    onchange: (startPoint: StartPoint) => void
  }

  let { value, onchange }: Props = $props()

  // Wait this long after the last keystroke before searching, so typing
  // "lillestrøm" sends one request instead of ten.
  const SEARCH_DELAY_MS = 250

  let editing = $state(false)
  let query = $state('')
  let results = $state<StopSearchResult[]>([])
  let searching = $state(false)
  let searchError = $state<string | null>(null)
  // bind:this (in the markup) puts the <input> element here, so we can call blur() on it.
  let input = $state<HTMLInputElement>()

  // Plain variables (no $state): the screen never shows them, so no reactivity is needed.
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let latestSearchId = 0

  // When not editing, the field shows the current choice instead of the search text.
  const shownText = $derived(editing ? query : value ? startPointLabel(value) : '')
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
  }

  function stopEditing() {
    editing = false
    clearTimeout(searchTimer)
    input?.blur() // closes the keyboard on the phone
  }

  function onInput(text: string) {
    query = text
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => runSearch(text), SEARCH_DELAY_MS)
  }

  async function runSearch(text: string) {
    // Answers can arrive out of order. Each search gets a number, and only the
    // newest search may update the list, so a slow old answer can't overwrite it.
    latestSearchId += 1
    const searchId = latestSearchId
    searching = true
    try {
      const found = await searchStops(text)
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

  function choose(startPoint: StartPoint) {
    onchange(startPoint)
    stopEditing()
  }

  function chooseStop(stop: StopSearchResult) {
    choose({ kind: 'stop', stopPlaceId: stop.id, name: stop.name })
  }
</script>

<div class="picker">
  <div class="bar-row">
    <!-- A <label> around the input: tapping "Fra" also focuses the field. -->
    <label class="bar">
      <span class="prefix">Fra</span>
      <input
        bind:this={input}
        type="search"
        value={shownText}
        placeholder={editing ? 'Søk etter stoppested' : 'Velg hvor du reiser fra'}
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
      <li>
        <button onclick={() => choose({ kind: 'currentLocation' })}>
          <span class="name">📍 Min posisjon</span>
          <span class="meta">Bruk der du er nå</span>
        </button>
      </li>
      <!-- (stop.id) is a key: it tells Svelte which row is which when the list changes. -->
      {#each results as stop (stop.id)}
        <li>
          <button onclick={() => chooseStop(stop)}>
            <span class="name">{stop.name}</span>
            <span class="meta">{describeStop(stop)}</span>
          </button>
        </li>
      {/each}
      {#if searching}
        <li class="status">Søker …</li>
      {:else if searchError}
        <li class="status error">{searchError}</li>
      {:else if showNoResults}
        <li class="status">Fant ingen stoppesteder.</li>
      {/if}
    </ul>
  {/if}
</div>

<style>
  .picker {
    /* The results list is positioned relative to this box. */
    position: relative;
    margin-bottom: 1rem;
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
    padding: 0 0.875rem;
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

  .status {
    padding: 0.625rem 0.75rem;
    color: var(--muted);
    font-size: 0.875rem;
  }

  .error {
    color: var(--warning);
  }
</style>
