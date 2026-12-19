<script lang="ts">
  // The departures: the selected one as the main card, the one before it as a
  // row above, and the later ones as rows below. Dragging (or a mouse wheel)
  // moves the selection one departure at a time, with a haptic tick per step.
  // Between steps the list follows the finger only a little, so each step has
  // to be "pushed" through. Letting go never adds steps. Tapping a row selects it.
  import type { Trip } from '../entur'
  import { tripKey } from '../departures'
  import { tick } from '../haptics'
  import { COLLAPSE_MS, collapseScale, ROW_HEIGHT_REM, SCROLL_MS, scrollStep } from '../scrollAnimation'
  import {
    anchorAfterStep,
    clampIndex,
    DRAG_THRESHOLD_PIXELS,
    resistanceOffset,
    stepFromAnchor,
    WHEEL_STEP_PIXELS,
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
  const collapseMs = reduceMotion ? 0 : COLLAPSE_MS

  // --- Moving the selection -------------------------------------------------

  /** Moves the selection by `steps` (negative = earlier). Ticks once if it moved. */
  function moveBy(steps: number) {
    goTo(clampIndex(selectedIndex + steps, trips.length))
  }

  function selectRow(index: number) {
    goTo(index)
  }

  /** Selects the departure at `index`, if it isn't already, with a tick. */
  function goTo(index: number) {
    if (index === selectedIndex) {
      return
    }
    startCollapse()
    onselect(index)
    tick()
  }

  // --- The main card collapsing into its row ------------------------------------
  // When the selection moves on, the card that was the main card becomes a row
  // at once. To show it shrinking into that row, a copy of the card (a "ghost")
  // is drawn on top of the row for a moment: its background shrinks to row
  // height while its content shrinks along and fades, and the row fades in
  // over it. The ghost is plain state, so going back simply stops drawing it.

  interface Ghost {
    id: number // tells ghosts apart, so a new one always starts its animation afresh
    key: string // tripKey of the departure that was the main card
    height: number // the card's height when it was left, in pixels
    scale: number // how small its content gets (see collapseScale)
  }

  let ghosts = $state<Ghost[]>([])
  let nextGhostId = 0
  // The main card's element (bind:this in the markup); null while none is drawn.
  let mainCardElement = $state<HTMLElement | null>(null)

  /** Starts a ghost for the main card that is about to be left. */
  function startCollapse() {
    const card = mainCardElement
    const trip = trips[selectedIndex]
    if (collapseMs === 0 || card === null || trip === undefined) {
      return // no animation (Reduce Motion), or nothing to collapse
    }
    // A fast drag can take several steps before the screen is redrawn. Only the
    // card actually on screen collapses, not departures that were skipped over.
    if (card.dataset.key !== tripKey(trip)) {
      return
    }
    const height = card.getBoundingClientRect().height
    // rem -> px: 1rem is the root element's font size.
    const rowHeight = ROW_HEIGHT_REM * parseFloat(getComputedStyle(document.documentElement).fontSize)
    const ghost: Ghost = { id: nextGhostId++, key: tripKey(trip), height, scale: collapseScale(height, rowHeight) }
    // At most one ghost per departure: a new one replaces an older one.
    ghosts = [...ghosts.filter((other) => other.key !== ghost.key), ghost]
    setTimeout(() => {
      ghosts = ghosts.filter((other) => other.id !== ghost.id)
    }, collapseMs)
  }

  /** The ghost to draw over the row for `key`, if its collapse is still running. */
  function ghostFor(key: string): Ghost | undefined {
    return ghosts.find((ghost) => ghost.key === key)
  }

  // --- Dragging ---------------------------------------------------------------
  // Plain variables (no $state): only the code below uses them, nothing on screen.

  let dragStartY: number | null = null // null while no finger is down
  let dragging = false // true once the finger has moved far enough to be a drag
  let anchorY = 0 // where the last step happened (or the drag started); see stepGesture.ts
  // A drag ends with the finger lifted, which the browser also reports as a
  // click on whatever is under it. This flag swallows that one click.
  let swallowNextClick = false

  // On screen, so $state: how far the list is pulled along by the finger
  // between steps (pixels). It always eases to a new value (see .track in the
  // styles), so it never jumps, not even when a step resets it.
  let pullOffset = $state(0)

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return // only the main mouse button
    }
    dragStartY = event.clientY
    anchorY = event.clientY
    dragging = false
  }

  function onPointerMove(event: PointerEvent) {
    if (dragStartY === null) {
      return
    }
    if (!dragging && Math.abs(event.clientY - dragStartY) >= DRAG_THRESHOLD_PIXELS) {
      dragging = true
      // Keep getting move events even when the finger leaves this element.
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    }
    if (!dragging) {
      return
    }
    // One step at a time, so a fast drag still steps through every departure.
    let direction = stepFromAnchor(event.clientY - anchorY)
    while (direction !== 0) {
      anchorY = anchorAfterStep(anchorY, direction)
      // Reset the pull before the step, so both land in the same screen update.
      pullOffset = resistanceOffset(event.clientY - anchorY)
      moveBy(direction)
      direction = stepFromAnchor(event.clientY - anchorY)
    }
    pullOffset = resistanceOffset(event.clientY - anchorY)
  }

  function onPointerUp() {
    if (dragging) {
      swallowNextClick = true
    }
    dragStartY = null
    dragging = false
    pullOffset = 0 // ease back into place
  }

  function onClickCapture(event: MouseEvent) {
    if (swallowNextClick) {
      swallowNextClick = false
      event.stopPropagation() // the row or button under the finger never hears about it
      event.preventDefault()
    }
  }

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
    class:has-hidden-row={hasHiddenRow}
    style:transform="translateY({pullOffset}px)"
    style:--collapse-ms="{collapseMs}ms"
  >
    <!-- (item.key) tells Svelte which entry is which. On each step, animate:scrollStep
         slides every entry from its old place to its new one (see scrollAnimation.ts). -->
    {#each shown as item (item.key)}
      <div class="item" role="listitem" animate:scrollStep={{ duration: scrollMs }}>
        {#if item.index === selectedIndex}
          <!-- data-key: which departure this card shows, checked by startCollapse. -->
          <div bind:this={mainCardElement} data-key={item.key}>
            <TripCard {from} {to} trip={item.trip} {now} {onsettings} />
          </div>
          {#if item.index < trips.length - 1}
            <h2>Senere avganger</h2>
          {/if}
        {:else}
          {@const ghost = ghostFor(item.key)}
          <!-- While this row's departure was just the main card, it fades in over the ghost. -->
          <div class="row-wrap" class:arriving={ghost !== undefined}>
            <TripRow trip={item.trip} {now} onselect={() => selectRow(item.index)} />
          </div>
          {#if ghost}
            <!-- {#key} redraws the ghost when a new one replaces it, so its animation
                 starts over. inert + aria-hidden: only a picture, never tapped or read. -->
            {#key ghost.id}
              <div
                class="ghost"
                inert
                aria-hidden="true"
                style:--from-height="{ghost.height}px"
                style:--scale={ghost.scale}
              >
                <div class="ghost-content">
                  <TripCard {from} {to} trip={item.trip} {now} {onsettings} />
                </div>
              </div>
            {/key}
          {/if}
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
    /* The pull always eases to its new value (never jumps), while dragging too. */
    transition: transform 0.15s ease-out;
  }

  /* Pull the list up by exactly one row plus the gap, so the first row sits just
     above the top edge, where .departures (overflow: hidden) hides it. The row
     height is fixed in TripRow.svelte (4.5rem) for this to line up. */
  .track.has-hidden-row {
    margin-top: -5rem; /* 4.5rem row + 0.5rem gap */
  }

  /* position: relative makes the item the frame the ghost is placed in.
     z-index: 0 makes each item its own layer, drawn in list order, so a later
     entry is always drawn over an earlier one, and a ghost that reaches into
     the entries below it goes under them. */
  .item {
    position: relative;
    z-index: 0;
  }

  /* --- The collapsing main card (see "ghost" in the script) --------------------
     All parts take --collapse-ms. The shrinking uses the same ease-out curve as
     the scroll (Svelte's quadOut written as a CSS curve). */

  /* Lies over the row, from the item's top edge; its height goes from the card's
     to the row's. overflow: hidden keeps the content inside its rounded corners. */
  .ghost {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 1;
    overflow: hidden;
    pointer-events: none;
    background: var(--surface);
    border-radius: 1.25rem;
    animation: ghost-shrink var(--collapse-ms) cubic-bezier(0.5, 1, 0.89, 1) forwards;
  }

  @keyframes ghost-shrink {
    from {
      height: var(--from-height);
    }
    to {
      height: 4.5rem; /* the row's height (TripRow.svelte) */
      border-radius: 0.875rem; /* the row's corners */
    }
  }

  /* The card's content shrinks evenly (no squashing) towards the top centre, as
     much as the ghost's height shrinks, and fades out on the way. Two animations
     at once, separated by a comma: the shrink eased, the fade at an even pace. */
  .ghost-content {
    transform-origin: top center;
    animation:
      ghost-content-shrink var(--collapse-ms) cubic-bezier(0.5, 1, 0.89, 1) forwards,
      ghost-content-fade var(--collapse-ms) linear forwards;
  }

  @keyframes ghost-content-shrink {
    from {
      transform: scale(1);
    }
    to {
      transform: scale(var(--scale));
    }
  }

  @keyframes ghost-content-fade {
    0%,
    25% {
      opacity: 1;
    }
    85%,
    100% {
      opacity: 0;
    }
  }

  /* The row is drawn above the ghost (z-index 2 over 1) and fades in during the
     second half, so at the end it simply covers the ghost, which has the row's
     size and colour by then. `both` keeps it invisible until it starts. */
  .row-wrap.arriving {
    position: relative;
    z-index: 2;
    animation: row-fade-in var(--collapse-ms) linear both;
  }

  @keyframes row-fade-in {
    0%,
    40% {
      opacity: 0;
    }
    100% {
      opacity: 1;
    }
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
