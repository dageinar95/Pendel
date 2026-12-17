<script lang="ts">
  // The collapsed form of the route: everything on one (wrapping) line, e.g.
  // "🚶 → Rognebærlia → Buss 81 → Myrvoll stasjon → Tog L2 → Oslo S" (the start is left out).
  import type { Trip } from '../entur'
  import { buildCompactRoute, buildTimeline } from '../timeline'
  import { modeLabel } from '../trips'

  interface Props {
    trip: Trip
    startName: string
    endName: string
  }

  let { trip, startName, endName }: Props = $props()

  const items = $derived(buildCompactRoute(buildTimeline(trip, startName, endName)))
</script>

<ol class="route">
  {#each items as item, index}
    {#if index > 0}<li class="arrow" aria-hidden="true">→</li>{/if}
    {#if item.kind === 'place'}
      <li class="place">{item.name}</li>
    {:else if item.kind === 'walk'}
      <li class="walk" aria-label="Gå">🚶</li>
    {:else}
      <li class="chip" data-mode={item.mode}>
        {modeLabel(item.mode)}
        {#if item.lineCode}<strong>{item.lineCode}</strong>{/if}
      </li>
    {/if}
  {/each}
</ol>

<style>
  .route {
    display: flex;
    flex-wrap: wrap; /* continue on the next line when it doesn't fit */
    align-items: center;
    gap: 0.375rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.9375rem;
    text-align: left;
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
