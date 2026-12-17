<script lang="ts">
  import { formatClock, formatDuration } from '../time'

  // Component inputs, similar to constructor parameters.
  interface Props {
    from: string
    to: string
    departure: Date
    arrival: Date
  }

  let { from, to, departure, arrival }: Props = $props()

  // $derived recomputes automatically whenever the props change.
  const duration = $derived(arrival.getTime() - departure.getTime())
</script>

<article class="card">
  <p class="route">{from} → {to}</p>
  <p class="times">{formatClock(departure)} – {formatClock(arrival)}</p>
  <p class="duration">{formatDuration(duration)}</p>
</article>

<style>
  /* Styles here only apply to this component. */
  .card {
    background: var(--surface);
    border-radius: 1.25rem;
    padding: 1.5rem;
    text-align: center;
  }

  .route {
    margin: 0;
    color: var(--muted);
  }

  .times {
    margin: 0.5rem 0;
    font-size: 2.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .duration {
    margin: 0;
    color: var(--accent);
    font-weight: 600;
  }
</style>
