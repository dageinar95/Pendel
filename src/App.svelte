<script lang="ts">
  import TripCard from './lib/components/TripCard.svelte'

  // Placeholder data until the Entur client is wired up.
  const departure = new Date(Date.now() + 7 * 60_000)
  const arrival = new Date(departure.getTime() + 34 * 60_000)
</script>

<main>
  <TripCard from="Hjemme" to="Jobb" {departure} {arrival} />
  <p class="hint">Skeleton: placeholder data, not live departures yet.</p>
</main>

<style>
  main {
    max-width: 32rem;
    margin: 0 auto;
    padding: calc(env(safe-area-inset-top) + 1rem) 1rem 1rem;
  }

  .hint {
    color: var(--muted);
    text-align: center;
    font-size: 0.875rem;
  }
</style>
