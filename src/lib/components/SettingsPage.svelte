<script lang="ts">
  // The settings page, opened with the ⚙︎ button: the user's home and work
  // places, and whether to choose the direction from the current position.
  import { onMount } from 'svelte'
  import {
    getCurrentPosition,
    getPermissionState,
    GeolocationError,
    type PermissionState,
  } from '../geolocation'
  import type { FixedPlace, PlaceChoice, SavedPlaces, StopChoice } from '../settings'
  import PlacePicker from './PlacePicker.svelte'

  /** Which saved place a field edits. */
  type SavedPlaceKey = 'home' | 'work'

  interface Props {
    savedPlaces: SavedPlaces
    /** Recently used stops, offered as quick choices. */
    recent: StopChoice[]
    /** Called with the new place, or null when the user removes it. */
    onchange: (key: SavedPlaceKey, place: FixedPlace | null) => void
    /** Whether "choose direction from where I am" is on. */
    autoDirectionByLocation: boolean
    onautodirectionchange: (enabled: boolean) => void
    onclose: () => void
  }

  let {
    savedPlaces,
    recent,
    onchange,
    autoDirectionByLocation,
    onautodirectionchange,
    onclose,
  }: Props = $props()

  // What the browser currently allows, read without prompting. Used for a hint.
  let permission = $state<PermissionState>('unknown')
  // A message after turning the switch on failed, e.g. permission was declined.
  let switchError = $state<string | null>(null)
  let askingForPosition = $state(false)

  const bothPlacesSet = $derived(savedPlaces.home !== null && savedPlaces.work !== null)

  onMount(async () => {
    permission = await getPermissionState()
  })

  /** Asks for location permission (shows the prompt). Used by the "Gi tilgang" button. */
  async function askForPermission() {
    switchError = null
    askingForPosition = true
    try {
      await getCurrentPosition()
    } catch (error) {
      switchError =
        error instanceof GeolocationError ? error.message : 'Kunne ikke finne posisjonen din.'
    } finally {
      askingForPosition = false
      permission = await getPermissionState()
    }
  }

  /**
   * Turning the switch on asks for location permission once, right away, so the
   * prompt comes when the user expects it. If it is declined, the switch goes back off.
   */
  async function onSwitchChange(checkbox: HTMLInputElement) {
    switchError = null
    if (!checkbox.checked) {
      onautodirectionchange(false)
      return
    }
    askingForPosition = true
    try {
      await getCurrentPosition() // shows the permission prompt if needed
      onautodirectionchange(true)
    } catch (error) {
      checkbox.checked = false // undo the tick on screen
      switchError =
        error instanceof GeolocationError ? error.message : 'Kunne ikke finne posisjonen din.'
    } finally {
      askingForPosition = false
      permission = await getPermissionState()
    }
  }

  function onPick(key: SavedPlaceKey, place: PlaceChoice) {
    // The fields don't offer "Min posisjon", but TypeScript can't know that, so check.
    if (place.kind !== 'currentLocation') {
      onchange(key, place)
    }
  }
</script>

<section class="settings">
  <header>
    <h1>Innstillinger</h1>
    <button class="done" onclick={onclose}>Ferdig</button>
  </header>

  <h2>Mine steder</h2>
  <p class="hint">
    Hjem og jobb vises som snarveier når du velger Fra og Til. Det kan være en adresse eller et
    stoppested.
  </p>

  <div class="field">
    <PlacePicker
      label="Hjem"
      placeholder="Legg til hjemmeadresse"
      value={savedPlaces.home}
      {recent}
      allowCurrentLocation={false}
      includeAddresses
      onchange={(place) => onPick('home', place)}
    />
    {#if savedPlaces.home}
      <button class="remove" onclick={() => onchange('home', null)}>Fjern hjem</button>
    {/if}
  </div>

  <div class="field">
    <PlacePicker
      label="Jobb"
      placeholder="Legg til jobbadresse"
      value={savedPlaces.work}
      {recent}
      allowCurrentLocation={false}
      includeAddresses
      onchange={(place) => onPick('work', place)}
    />
    {#if savedPlaces.work}
      <button class="remove" onclick={() => onchange('work', null)}>Fjern jobb</button>
    {/if}
  </div>

  <h2>Retning</h2>
  <label class="switch-row">
    <span class="switch-text">
      <span class="switch-title">Velg retning ut fra hvor jeg er</span>
      <span class="hint">
        Når du åpner appen: er du innen 2 km fra hjem eller jobb, går turen derfra til det andre
        stedet. Ellers velges retningen ut fra klokka: til jobb før kl. 12, hjem etter.
      </span>
    </span>
    <input
      type="checkbox"
      checked={autoDirectionByLocation}
      disabled={askingForPosition}
      onchange={(event) => onSwitchChange(event.currentTarget)}
    />
  </label>
  {#if switchError}
    <p class="hint error">{switchError}</p>
  {:else if autoDirectionByLocation && permission !== 'granted'}
    <p class="hint">
      Appen har ikke tilgang til posisjonen din akkurat nå, så retningen velges ut fra klokka.
    </p>
    {#if permission !== 'denied'}
      <!-- Not decided yet (or unknown): offer the prompt. If denied, only iOS settings can undo it. -->
      <button class="grant" disabled={askingForPosition} onclick={askForPermission}>
        Gi tilgang til posisjon
      </button>
    {/if}
  {/if}
  {#if !bothPlacesSet}
    <p class="hint">Legg til både hjem og jobb for at retningen skal velges automatisk.</p>
  {/if}
</section>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between; /* title on the left, "Ferdig" on the right */
    min-height: 2.75rem;
    margin-bottom: 1rem;
  }

  h1 {
    margin: 0;
    font-size: 1.5rem;
  }

  .done {
    border: none;
    background: none;
    color: var(--accent);
    font: inherit;
    font-weight: 600;
    padding: 0.5rem 0;
  }

  h2 {
    margin: 0 0 0.25rem;
    font-size: 0.875rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }

  .hint {
    margin: 0 0 1rem;
    color: var(--muted);
    font-size: 0.875rem;
  }

  .field {
    display: flex;
    flex-direction: column; /* the field, then the "Fjern" link under it */
    gap: 0.25rem;
    margin-bottom: 0.75rem;
  }

  .switch-row {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.875rem;
    margin-bottom: 0.5rem;
    background: var(--surface);
    border-radius: 0.875rem;
  }

  .switch-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .switch-title {
    font-weight: 600;
  }

  .switch-text .hint {
    margin: 0;
  }

  input[type='checkbox'] {
    width: 1.5rem;
    height: 1.5rem;
    accent-color: var(--accent); /* the tick box in the app's green */
  }

  .error {
    color: var(--warning);
  }

  .grant {
    margin-bottom: 0.75rem;
    padding: 0.625rem 1rem;
    border: none;
    border-radius: 0.75rem;
    background: var(--surface);
    color: var(--accent);
    font: inherit;
    font-weight: 600;
  }

  .remove {
    align-self: flex-end; /* push only this link to the right; the field stays full width */
    border: none;
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 0.8125rem;
    padding: 0.25rem 0;
  }
</style>
