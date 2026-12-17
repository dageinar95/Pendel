<script lang="ts">
  // A compact line in the list of later trips under the main card.
  import type { Trip } from '../entur'
  import { formatClock, formatDepartsIn, formatDuration } from '../time'
  import { departureDelayMinutes } from '../trips'
  import LineChips from './LineChips.svelte'

  let { trip, now }: { trip: Trip; now: Date } = $props()

  const duration = $derived(trip.expectedArrival.getTime() - trip.expectedDeparture.getTime())
  const delay = $derived(departureDelayMinutes(trip))
</script>

<li class="row">
  <div class="when">
    <span class="departs-in">{formatDepartsIn(trip.expectedDeparture, now)}</span>
    <span class="times">
      {formatClock(trip.expectedDeparture)} – {formatClock(trip.expectedArrival)}
      {#if delay > 0}<span class="delay">+{delay}</span>{/if}
    </span>
  </div>
  <LineChips {trip} />
  <span class="duration">{formatDuration(duration)}</span>
</li>

<style>
  .row {
    display: grid;
    /* three columns: time info, chips (takes the free space), duration */
    grid-template-columns: 6.5rem 1fr auto;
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

  .duration {
    color: var(--accent);
    font-weight: 600;
    white-space: nowrap;
  }
</style>
