<script lang="ts">
  // The collapsed form of the route: everything on one (wrapping) line, e.g.
  // "🚶 → Rognebærlia → Buss 81 → Myrvoll stasjon → Tog L2 → Oslo S" (the start is left out).
  import type { Trip } from '../entur'
  import { buildCompactRoute, buildTimeline, type CompactRouteItem } from '../timeline'
  import { modeLabel } from '../trips'

  interface Props {
    trip: Trip
    startName: string
    endName: string
  }

  let { trip, startName, endName }: Props = $props()

  const items = $derived(buildCompactRoute(buildTimeline(trip, startName, endName)))
  const first = $derived(items[0])
  const rest = $derived(items.slice(1))
</script>

<!-- A snippet is a reusable piece of markup inside this component, like a small
     private method that returns HTML. {@render item(x)} below "calls" it. -->
{#snippet item(entry: CompactRouteItem)}
  {#if entry.kind === 'place'}
    <span class="place">{entry.name}</span>
  {:else if entry.kind === 'walk'}
    <span class="walk" aria-label="Gå">🚶</span>
  {:else}
    <span class="chip" data-mode={entry.mode}>
      {modeLabel(entry.mode)}
      {#if entry.lineCode}<strong>{entry.lineCode}</strong>{/if}
    </span>
  {/if}
{/snippet}

{#if first}
  <ol class="route">
    <li class="step">{@render item(first)}</li>
    {#each rest as entry}
      <!-- Each arrow is kept together with the item after it. When the pair doesn't
           fit, the whole pair moves to the next line, so every new line starts
           with an arrow at the left edge. -->
      <li class="step">
        <span class="arrow" aria-hidden="true">→</span>
        {@render item(entry)}
      </li>
    {/each}
  </ol>
{/if}

<style>
  .route {
    display: flex;
    flex-wrap: wrap; /* continue on the next line when it doesn't fit */
    gap: 0.375rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.9375rem;
    text-align: left;
  }

  /* Same minimum height for every step, so text and the taller chips line up. */
  .step {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 1.75rem;
  }

  .place {
    font-weight: 600;
  }

  .arrow {
    color: var(--muted);
  }

  .chip {
    padding: 0.15rem 0.5rem;
    border-radius: 0.5rem;
    background: var(--chip, var(--mode-other));
    color: #fff;
    font-size: 0.875rem;
    white-space: nowrap; /* keep "Tog L2" together */
  }

  .chip[data-mode='rail'] { --chip: var(--mode-rail); }
  .chip[data-mode='bus'],
  .chip[data-mode='coach'] { --chip: var(--mode-bus); }
  .chip[data-mode='tram'] { --chip: var(--mode-tram); }
  .chip[data-mode='metro'] { --chip: var(--mode-metro); }
  .chip[data-mode='water'] { --chip: var(--mode-water); }
  .chip[data-mode='air'] { --chip: var(--mode-air); }
</style>
