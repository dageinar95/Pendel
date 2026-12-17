<script lang="ts">
  import type { Trip } from '../entur'
  import { formatClock, formatDepartsIn, formatDuration } from '../time'
  import { departureDelayMinutes, transferCount } from '../trips'
  import LineChips from './LineChips.svelte'

  // Component inputs, similar to constructor parameters.
  interface Props {
    from: string
    to: string
    trip: Trip
    /** Current time, passed in so the "om X min" text updates as time passes. */
    now: Date
  }

  let { from, to, trip, now }: Props = $props()

  // $derived recomputes automatically whenever the props change.
  const duration = $derived(trip.expectedArrival.getTime() - trip.expectedDeparture.getTime())
  const transfers = $derived(transferCount(trip))
  const delay = $derived(departureDelayMinutes(trip))
</script>

<article class="card">
  <p class="route">{from} → {to}</p>
  <p class="departs-in">{formatDepartsIn(trip.expectedDeparture, now)}</p>
  <p class="times">
    {formatClock(trip.expectedDeparture)} – {formatClock(trip.expectedArrival)}
  </p>
  <p class="summary">
    <span class="duration">{formatDuration(duration)}</span>
    · {transfers === 0 ? 'Direkte' : transfers === 1 ? '1 bytte' : `${transfers} bytter`}
    {#if delay > 0}<span class="delay">· {delay} min forsinket</span>{/if}
  </p>
  <div class="lines"><LineChips {trip} /></div>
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

  .route {
    color: var(--muted);
  }

  .departs-in {
    margin-top: 0.75rem;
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

  .lines {
    display: flex;
    justify-content: center; /* centre the chips in the card */
    margin-top: 1rem;
  }
</style>
