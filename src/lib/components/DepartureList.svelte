<script lang="ts">
  // The departures: the selected one as the main card, the one before it as a
  // row above, and the later ones as rows below. Dragging (or a mouse wheel)
  // moves the selection one departure at a time, with a haptic tick per step.
  // Between steps the list follows the finger only a little, so each step has
  // to be "pushed" through. A fast flick moves a few more. Tapping a row selects it.
  import { onDestroy } from 'svelte'
  import type { Trip } from '../entur'
  import { tripKey } from '../departures'
  import { tick } from '../haptics'
  import { SCROLL_MS, scrollStep } from '../scrollAnimation'
  import {
    clampIndex,
    DRAG_THRESHOLD_PIXELS,
    dragSteps,
    flickDelays,
    flickSteps,
    releaseSpeed,
    resistanceOffset,
    WHEEL_STEP_PIXELS,
    type PointerSample,
  } from '../stepGesture'
  import TripCard from './TripCard.svelte'
  import TripRow from './TripRow.svelte'

  interface Props {
    /** Upcoming trips, in the order shown. */
    trips: Trip[]
    selectedIndex: number
    now: Date
    from: string
    to: string
    onselect: (index: number) => void
    onsettings: () => void
  }

  let { trips, selectedIndex, now, from, to, onselect, onsettings }: Props = $props()

  /** Rows drawn below the main card. More than fit on screen; the rest are cut off. */
  const ROWS_AFTER = 12

  // The slice of trips drawn: two before the selected one, the selected one, and
  // ROWS_AFTER more. The first of the two before is hidden above the top edge
  // (see .track.has-hidden-row): when the selection moves on, the row at the top
  // scrolls up into that hidden place instead of disappearing, so every entry
  // simply slides from one place to another and nothing pops in or out.
  const firstShown = $derived(Math.max(selectedIndex - 2, 0))
  const hasHiddenRow = $derived(selectedIndex >= 2)
  const shown = $derived(
    trips
      .slice(firstShown, selectedIndex + ROWS_AFTER + 1)
      .map((trip, offset) => ({ trip, index: firstShown + offset, key: tripKey(trip) })),
  )

  // People who turned on "Reduce Motion" in the phone's accessibility settings get no animation.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const scrollMs = reduceMotion ? 0 : SCROLL_MS

  // --- Moving the selection -------------------------------------------------

  /** Moves the selection by `steps` (negative = earlier). Ticks once if it moved. */
  function moveBy(steps: number) {
    goTo(clampIndex(selectedIndex + steps, trips.length))
  }

  function selectRow(index: number) {
    stopFlick()
    goTo(index)
  }

  /** Selects the departure at `index`, if it isn't already, with a tick. */
  function goTo(index: number) {
    if (index === selectedIndex) {
      return
    }
    onselect(index)
    tick()
  }

  // --- Dragging ---------------------------------------------------------------
  // Plain variables (no $state): only the code below uses them, nothing on screen.

  let dragStartY: number | null = null // null while no finger is down
  let dragging = false // true once the finger has moved far enough to be a drag
  let stepsTaken = 0 // steps already applied in this drag
  let samples: PointerSample[] = []
  // A drag ends with the finger lifted, which the browser also reports as a
  // click on whatever is under it. This flag swallows that one click.
  let swallowNextClick = false

  // On screen, so $state: how far the list is pulled along by the finger
  // between steps (pixels), and whether a drag is going on right now (then the
  // list follows the finger directly; otherwise it eases back into place).
  let pullOffset = $state(0)
  let followingFinger = $state(false)

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return // only the main mouse button
    }
    stopFlick()
    dragStartY = event.clientY
    dragging = false
    stepsTaken = 0
    samples = [{ y: event.clientY, time: event.timeStamp }]
  }

  function onPointerMove(event: PointerEvent) {
    if (dragStartY === null) {
      return
    }
    const totalDy = event.clientY - dragStartY
    if (!dragging && Math.abs(totalDy) >= DRAG_THRESHOLD_PIXELS) {
      dragging = true
      followingFinger = true
      // Keep getting move events even when the finger leaves this element.
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    }
    if (!dragging) {
      return
    }
    samples.push({ y: event.clientY, time: event.timeStamp })
    // One step at a time, so a fast drag still ticks once per departure passed.
    const steps = dragSteps(totalDy)
    while (stepsTaken !== steps) {
      const direction = Math.sign(steps - stepsTaken)
      moveBy(direction)
      stepsTaken += direction
    }
    pullOffset = resistanceOffset(totalDy, stepsTaken)
  }

  function onPointerUp() {
    if (dragging) {
      swallowNextClick = true
      startFlick(flickSteps(releaseSpeed(samples)))
    }
    dragStartY = null
    dragging = false
    followingFinger = false
    pullOffset = 0 // ease back into place (see the transition in the styles)
  }

  function onClickCapture(event: MouseEvent) {
    if (swallowNextClick) {
      swallowNextClick = false
      event.stopPropagation() // the row or button under the finger never hears about it
      event.preventDefault()
    }
  }

  // --- Flicking ---------------------------------------------------------------

  let flickTimer: ReturnType<typeof setTimeout> | undefined

  /** Moves `steps` more departures, one at a time with growing pauses, so it slows down. */
  function startFlick(steps: number) {
    const direction = Math.sign(steps) // +1, -1 or 0
    const delays = flickDelays(steps)
    let next = 0
    function step() {
      if (next >= delays.length) {
        return
      }
      flickTimer = setTimeout(() => {
        moveBy(direction)
        next += 1
        step()
      }, delays[next])
    }
    step()
  }

  function stopFlick() {
    clearTimeout(flickTimer)
  }

  onDestroy(stopFlick)

  // --- Mouse wheel and trackpad (desktop) -------------------------------------

  let wheelDistance = 0

  function onWheel(event: WheelEvent) {
    wheelDistance += event.deltaY
    while (Math.abs(wheelDistance) >= WHEEL_STEP_PIXELS) {
      const direction = Math.sign(wheelDistance)
      moveBy(direction)
      wheelDistance -= direction * WHEEL_STEP_PIXELS
    }
  }
</script>

<!-- The list has its own gestures, so it tells the browser not to scroll the page
     on touch here (touch-action: none, in the styles). -->
<div
  class="departures"
  role="list"
  onpointerdown={onPointerDown}
  onpointermove={onPointerMove}
  onpointerup={onPointerUp}
  onpointercancel={onPointerUp}
  onclickcapture={onClickCapture}
  onwheel={onWheel}
>
  <!-- style:transform sets one CSS property from code: here the pull while dragging. -->
  <div
    class="track"
    class:easing={!followingFinger}
    class:has-hidden-row={hasHiddenRow}
    style:transform="translateY({pullOffset}px)"
  >
    <!-- (item.key) tells Svelte which entry is which. On each step, animate:scrollStep
         slides every entry from its old place to its new one (see scrollAnimation.ts). -->
    {#each shown as item (item.key)}
      <div role="listitem" animate:scrollStep={{ duration: scrollMs }}>
        {#if item.index === selectedIndex}
          <TripCard {from} {to} trip={item.trip} {now} {onsettings} />
          {#if item.index < trips.length - 1}
            <h2>Senere avganger</h2>
          {/if}
        {:else}
          <TripRow trip={item.trip} {now} onselect={() => selectRow(item.index)} />
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .departures {
    /* Fill the rest of the screen; rows that don't fit are cut off at the bottom. */
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none; /* our own drag handling instead of page scrolling */
    user-select: none; /* dragging should not select text */
    -webkit-user-select: none;
  }

  .track {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  /* Pull the list up by exactly one row plus the gap, so the first row sits just
     above the top edge, where .departures (overflow: hidden) hides it. The row
     height is fixed in TripRow.svelte (4.5rem) for this to line up. */
  .track.has-hidden-row {
    margin-top: -5rem; /* 4.5rem row + 0.5rem gap */
  }

  /* When the finger is lifted, slide back into place instead of jumping. */
  .track.easing {
    transition: transform 0.15s ease-out;
  }

  h2 {
    margin: 1rem 0 0.25rem;
    font-size: 0.875rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }
</style>
