<script lang="ts">
  // A compact line in the list of later trips under the main card.
  import type { Trip } from '../entur'
  import { formatDepartsIn, formatDuration } from '../time'
  import { aimedBoardingTime, boardingTime, departureDelayMinutes } from '../trips'
  import Clock from './Clock.svelte'
  import LineChips from './LineChips.svelte'

  let { trip, now }: { trip: Trip; now: Date } = $props()

  // Measured from the first ride, like the countdown and the clock times shown.
  const duration = $derived(trip.expectedArrival.getTime() - boardingTime(trip).getTime())
  const delay = $derived(departureDelayMinutes(trip))
</script>

<li class="row">
  <div class="when">
    <span class="departs-in">{formatDepartsIn(boardingTime(trip), now)}</span>
    <span class="times">
      <Clock expected={boardingTime(trip)} aimed={aimedBoardingTime(trip)} />
      –
      <Clock expected={trip.expectedArrival} aimed={trip.aimedArrival} />
      {#if delay > 0}<span class="delay">+{delay}</span>{/if}
    </span>
  </div>
  <div class="lines"><LineChips {trip} /></div>
  <span class="duration">{formatDuration(duration)}</span>
</li>

<style>
  .row {
    display: grid;
    /* three columns: time info, chips (takes the free space), duration */
    /* minmax(0, 1fr): the chips column may shrink below its content's width, so
       long content is cut off instead of pushing into the duration column. */
    grid-template-columns: 6.5rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.75rem;
    padding: 0.875rem 1rem;
    background: var(--surface);
    border-radius: 0.875rem;
  }

  .when {
    display: flex;
    flex-direction: column; /* stack "om X min" above the clock times */
  }

  .departs-in {
    font-weight: 700;
  }

  .times {
    color: var(--muted);
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
  }

  .delay {
    color: var(--warning);
  }

  .lines {
    overflow: hidden; /* cut off chips that don't fit, rather than overlap */
  }

  .duration {
    color: var(--accent);
    font-weight: 600;
    white-space: nowrap;
  }
</style>
