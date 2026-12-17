<script lang="ts">
  // A compact line for a departure that is not the main card: the later ones
  // below it, and the one just before it, above. Tapping it makes it the main card.
  import type { Trip } from '../entur'
  import { formatDepartsIn, formatDuration } from '../time'
  import { aimedBoardingTime, boardingTime, departureDelayMinutes } from '../trips'
  import Clock from './Clock.svelte'
  import LineChips from './LineChips.svelte'

  interface Props {
    trip: Trip
    now: Date
    /** Called when the row is tapped. */
    onselect: () => void
  }

  let { trip, now, onselect }: Props = $props()

  // Measured from the first ride, like the countdown and the clock times shown.
  const duration = $derived(trip.expectedArrival.getTime() - boardingTime(trip).getTime())
  const delay = $derived(departureDelayMinutes(trip))
</script>

<!-- role="button" and tabindex="0" make the row act like a button for screen readers and
     the keyboard; onkeydown lets Enter and space select it, as on a real button. -->
<div
  class="row"
  role="button"
  tabindex="0"
  onclick={onselect}
  onkeydown={(event) => {
    if (event.key === 'Enter' || event.key === ' ') onselect()
  }}
>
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
</div>

<style>
  .row {
    display: grid;
    /* three columns: time info, chips (takes the free space), duration */
    /* minmax(0, 1fr): the chips column may shrink below its content's width, so
       long content is cut off instead of pushing into the duration column. */
    /* 7.5rem fits "08:13 – 08:45 +12" on one line. */
    grid-template-columns: 7.5rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.75rem;
    /* A fixed height, so the departure list can hide exactly one row above its
       top edge (see DepartureList.svelte, which uses 4.5rem too). */
    height: 4.5rem;
    box-sizing: border-box; /* the padding counts inside the height */
    padding: 0.875rem 1rem;
    background: var(--surface);
    border-radius: 0.875rem;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent; /* no grey flash on iPhone when tapped */
  }

  .when {
    display: flex;
    flex-direction: column; /* stack "om X min" above the clock times */
  }

  .departs-in {
    font-weight: 700;
  }

  .times {
    white-space: nowrap; /* never wrap: the row has a fixed height */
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
