<script lang="ts">
  // The step-by-step route on the main card: places down the left, with the
  // walks and rides between them drawn as a vertical line.
  import type { Trip } from '../entur'
  import Clock from './Clock.svelte'
  import { buildTimeline, formatDistance, platformWord } from '../timeline'
  import { modeLabel } from '../trips'

  interface Props {
    trip: Trip
    /** Name for the first place, e.g. "Min posisjon" or "Oslo S". */
    startName: string
    /** Name for the destination. */
    endName: string
  }

  let { trip, startName, endName }: Props = $props()

  const entries = $derived(buildTimeline(trip, startName, endName))
</script>

<ol class="timeline">
  {#each entries as entry, index}
    <!-- `entry.kind` says which type it is; inside each branch TypeScript knows the fields. -->
    {#if entry.kind === 'place'}
      <li class="place">
        <span class="time"><Clock expected={entry.time} aimed={entry.aimedTime} /></span>
        <span class="marker" aria-hidden="true"></span>
        <span class="text">
          <span class="name">{entry.name}</span>
          {#if entry.platform}
            <span class="platform">{platformWord(entries, index)} {entry.platform}</span>
          {/if}
          {#if entry.waitMinutes > 0}
            <span class="wait">overgangstid {entry.waitMinutes} min</span>
          {/if}
        </span>
      </li>
    {:else if entry.kind === 'walk'}
      <li class="step" data-mode="foot">
        <span class="time"></span>
        <span class="marker" aria-hidden="true"></span>
        <span class="text">
          <span aria-label="Gå">🚶</span>
          {formatDistance(entry.distanceMeters)} · {entry.durationMinutes} min
        </span>
      </li>
    {:else}
      <li class="step" data-mode={entry.mode}>
        <span class="time"></span>
        <span class="marker" aria-hidden="true"></span>
        <span class="text">
          <span class="chip">
            {modeLabel(entry.mode)}
            {#if entry.lineCode}<strong>{entry.lineCode}</strong>{/if}
          </span>
          {entry.durationMinutes} min
        </span>
      </li>
    {/if}
  {/each}
</ol>

<style>
  .timeline {
    margin: 0;
    padding: 0;
    list-style: none;
    text-align: left;
  }

  li {
    /* Three columns: clock time | line and dots | text */
    display: grid;
    grid-template-columns: 3rem 1rem 1fr;
    column-gap: 0.625rem;
    align-items: center;
  }

  .time {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    text-align: right;
  }

  /* The middle column. Its look is drawn with ::before, an extra box CSS adds
     inside the element without any extra HTML. */
  .marker {
    display: flex;
    justify-content: center;
    align-self: stretch; /* full row height, so the line reaches top to bottom */
  }

  .marker::before {
    content: '';
  }

  /* Places: a hollow dot. */
  .place .marker {
    align-items: center;
  }

  .place .marker::before {
    width: 0.75rem;
    height: 0.75rem;
    border: 2px solid var(--text);
    border-radius: 50%;
    background: var(--surface);
  }

  .place .text {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 0.5rem;
    padding: 0.125rem 0;
  }

  .name {
    font-weight: 600;
  }

  .platform,
  .wait {
    color: var(--muted);
    font-size: 0.8125rem;
  }

  .wait {
    color: var(--warning);
  }

  /* Steps: a vertical line in the mode's colour. */
  .step {
    --line: var(--mode-other);
    min-height: 2.75rem;
  }

  .step .marker::before {
    width: 4px;
    border-radius: 2px;
    background: var(--line);
  }

  /* Walks: a dotted line instead of a solid one. */
  .step[data-mode='foot'] .marker::before {
    width: 0;
    border-left: 3px dotted var(--muted);
    background: none;
  }

  .step[data-mode='rail'] { --line: var(--mode-rail); }
  .step[data-mode='bus'],
  .step[data-mode='coach'] { --line: var(--mode-bus); }
  .step[data-mode='tram'] { --line: var(--mode-tram); }
  .step[data-mode='metro'] { --line: var(--mode-metro); }
  .step[data-mode='water'] { --line: var(--mode-water); }
  .step[data-mode='air'] { --line: var(--mode-air); }

  .step .text {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.5rem;
    padding: 0.5rem 0;
    color: var(--muted);
    font-size: 0.875rem;
  }

  .chip {
    padding: 0.15rem 0.5rem;
    border-radius: 0.5rem;
    background: var(--line); /* same colour as the line next to it */
    color: #fff;
  }
</style>
