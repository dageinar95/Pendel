<script lang="ts">
  import type { Trip } from '../entur'
  import { formatDepartsIn, formatDuration } from '../time'
  import { aimedBoardingTime, boardingTime, departureDelayMinutes, transferCount } from '../trips'
  import Clock from './Clock.svelte'
  import { loadTimelineExpanded, saveTimelineExpanded } from '../settings'
  import CompactRoute from './CompactRoute.svelte'
  import SettingsButton from './SettingsButton.svelte'
  import TripTimeline from './TripTimeline.svelte'

  // Component inputs, similar to constructor parameters.
  interface Props {
    from: string
    to: string
    trip: Trip
    /** Current time, passed in so the "om X min" text updates as time passes. */
    now: Date
    /** Opens the settings page (the ⚙︎ button in the card's top-right corner). */
    onsettings: () => void
  }

  let { from, to, trip, now, onsettings }: Props = $props()

  // $derived recomputes automatically whenever the props change.
  // Measured from the first ride, like the countdown and the clock times shown.
  const duration = $derived(trip.expectedArrival.getTime() - boardingTime(trip).getTime())
  const transfers = $derived(transferCount(trip))
  const delay = $derived(departureDelayMinutes(trip))

  // Collapsed (one line) or expanded (every step). Remembered between visits.
  let expanded = $state(loadTimelineExpanded())

  function toggleExpanded() {
    expanded = !expanded
    saveTimelineExpanded(expanded)
  }
</script>

<article class="card">
  <!-- Three columns: an empty one as wide as the button, the heading, the button.
       The empty column keeps the heading centred in the card. -->
  <div class="card-header">
    <span></span>
    <p class="heading">{from} → {to}</p>
    <SettingsButton onclick={onsettings} />
  </div>
  <p class="departs-in">{formatDepartsIn(boardingTime(trip), now)}</p>
  <p class="times">
    <Clock expected={boardingTime(trip)} aimed={aimedBoardingTime(trip)} />
    –
    <Clock expected={trip.expectedArrival} aimed={trip.aimedArrival} />
  </p>
  <p class="summary">
    <span class="duration">{formatDuration(duration)}</span>
    · {transfers === 0 ? 'Direkte' : transfers === 1 ? '1 bytte' : `${transfers} bytter`}
    {#if delay > 0}<span class="delay">· {delay} min forsinket</span>{/if}
  </p>
  <div class="route">
    <div class="route-header">
      <!-- aria-expanded tells screen readers whether the steps are shown. -->
      <button
        class="toggle"
        class:expanded
        aria-expanded={expanded}
        aria-label={expanded ? 'Skjul steg' : 'Vis alle steg'}
        onclick={toggleExpanded}
      >
        ›
      </button>
      <div class="route-summary">
        {#if expanded}
          <span class="route-title">Reiserute</span>
        {:else}
          <CompactRoute {trip} startName={from} endName={to} />
        {/if}
      </div>
    </div>
    {#if expanded}
      <div class="timeline"><TripTimeline {trip} startName={from} endName={to} /></div>
    {/if}
  </div>
</article>

<style>
  /* Styles here only apply to this component. */
  .card {
    background: var(--surface);
    border-radius: 1.25rem;
    padding: 1.5rem;
    text-align: center;
  }

  p {
    margin: 0;
  }

  .card-header {
    display: grid;
    grid-template-columns: 2.75rem 1fr 2.75rem;
    align-items: center;
    /* Pull the row up and out into the padding, so the button sits in the corner. */
    margin: -0.75rem -0.75rem 0;
  }

  .heading {
    color: var(--muted);
  }

  .departs-in {
    margin-top: 0.25rem;
    font-size: 3rem;
    font-weight: 800;
    line-height: 1.1;
  }

  .times {
    margin-top: 0.25rem;
    font-size: 1.25rem;
    font-variant-numeric: tabular-nums; /* all digits equally wide, so times line up */
  }

  .summary {
    margin-top: 0.5rem;
    color: var(--muted);
  }

  .duration {
    color: var(--accent);
    font-weight: 600;
  }

  .delay {
    color: var(--warning);
  }

  .route {
    margin-top: 1.25rem;
    padding-top: 1rem;
    border-top: 1px solid rgb(255 255 255 / 0.08); /* thin divider above the route */
  }

  .route-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  /* The route (or title) takes all the width the arrow button doesn't need. */
  .route-summary {
    flex: 1;
    text-align: left;
  }

  .route-title {
    color: var(--muted);
    font-size: 0.875rem;
    text-align: left;
  }

  .toggle {
    flex-shrink: 0;
    /* 44px: Apple's recommended minimum size for something you tap. */
    width: 2.75rem;
    height: 2.75rem;
    border: none;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.06);
    color: var(--text);
    font-size: 1.5rem;
    line-height: 1;
    /* Animate the turn below instead of jumping. */
    transition: transform 0.2s ease;
  }

  /* class:expanded (in the markup) adds this class while expanded:
     the arrow turns from pointing right (›) to pointing down. */
  .toggle.expanded {
    transform: rotate(90deg);
  }

  .timeline {
    margin-top: 0.75rem;
  }
</style>
