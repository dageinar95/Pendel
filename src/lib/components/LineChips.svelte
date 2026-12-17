<script lang="ts">
  import type { Trip } from '../entur'
  import { modeLabel, rideLegs } from '../trips'

  let { trip }: { trip: Trip } = $props()

  const legs = $derived(rideLegs(trip))
</script>

<!-- {#each list as item} repeats the markup once per item, like a for-loop. -->
<ul class="chips">
  {#each legs as leg, index}
    {#if index > 0}<li class="arrow" aria-hidden="true">›</li>{/if}
    <!-- data-mode lets the CSS below pick a colour per transport mode. -->
    <li class="chip" data-mode={leg.mode}>
      {modeLabel(leg.mode)}
      {#if leg.lineCode}<strong>{leg.lineCode}</strong>{/if}
    </li>
  {:else}
    <!-- {:else} inside #each shows when the list is empty: a walk-only trip. -->
    <li class="chip" data-mode="foot">Gå</li>
  {/each}
</ul>

<style>
  .chips {
    display: flex; /* lay the chips out in a row */
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chip {
    padding: 0.2rem 0.55rem;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    background: var(--chip, #475569);
    color: #fff;
  }

  /* [data-mode='rail'] matches elements whose data-mode attribute is "rail". */
  .chip[data-mode='rail'] { --chip: #2563eb; }
  .chip[data-mode='bus'],
  .chip[data-mode='coach'] { --chip: #dc2626; }
  .chip[data-mode='tram'] { --chip: #0891b2; }
  .chip[data-mode='metro'] { --chip: #ea580c; }
  .chip[data-mode='water'] { --chip: #0d9488; }
  .chip[data-mode='air'] { --chip: #7c3aed; }

  .arrow {
    color: var(--muted);
  }
</style>
