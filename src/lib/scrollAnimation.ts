// The animation for moving between departures: every entry slides from where
// it was to where it is now, so the list visibly scrolls. Used with Svelte's
// `animate:` directive, which calls it with each entry's old and new position.
//
// The entry that becomes the main card grows from row size to card size while
// it moves, by revealing it from the top down (clip-path). Without this it
// would appear at full size at once and cover the rows below it while sliding,
// which looked like the cards melting into each other.
//
// The main card that is left does the opposite: it collapses into its row
// (collapseCard below), fading out over the row that takes its place.
import type { AnimationConfig } from 'svelte/animate'
import { quadOut } from 'svelte/easing'
import type { TransitionConfig } from 'svelte/transition'

/** How long one step takes, in milliseconds: slow enough to see the list scroll. */
export const SCROLL_MS = 450
/** Corner rounding of the main card, so the growing card keeps round corners. */
const CARD_RADIUS = '1.25rem'
/** Height of a row (TripRow.svelte), which a collapsing card shrinks to. */
const ROW_HEIGHT_REM = 4.5

/** Old and new position of an entry, as the browser measured them. */
interface Positions {
  from: DOMRect
  to: DOMRect
}

/**
 * The parts of one animation frame, for an entry that moves `dy` pixels and is
 * `hiddenHeight` taller than it was (0 if it got smaller). `remaining` goes from
 * 1 (start) to 0 (end). Kept separate from the DOM so it can be tested.
 */
export function scrollFrame(dy: number, hiddenHeight: number, remaining: number) {
  return {
    // Start at the old place (dy away) and slide to the new one.
    offsetY: dy * remaining,
    // Hide the part that wasn't there before, and reveal it gradually.
    clipBottom: hiddenHeight * remaining,
  }
}

/**
 * Svelte animation: slides an entry from its old to its new position, and
 * unfolds it if it grew. `options.duration` 0 turns it off (Reduce Motion).
 */
export function scrollStep(
  _node: Element,
  { from, to }: Positions,
  options: { duration?: number } = {},
): AnimationConfig {
  const dy = from.top - to.top
  const hiddenHeight = Math.max(to.height - from.height, 0)
  return {
    duration: options.duration ?? SCROLL_MS,
    // quadOut: eases out, but starts more gently than cubicOut, so it looks calmer.
    easing: quadOut,
    // Svelte calls css() for each frame: t goes 0 -> 1, u = 1 - t.
    css: (_t, u) => {
      const frame = scrollFrame(dy, hiddenHeight, u)
      const move = `transform: translateY(${frame.offsetY}px);`
      if (hiddenHeight === 0) {
        return move // not growing: just slide, keeping its own corners
      }
      return move + `clip-path: inset(0 0 ${frame.clipBottom}px 0 round ${CARD_RADIUS});`
    },
  }
}

/**
 * One frame of a collapsing card that is `cardHeight` tall and shrinks to
 * `rowHeight`. `remaining` goes from 1 (start, full card) to 0 (end, row size).
 */
export function collapseFrame(cardHeight: number, rowHeight: number, remaining: number) {
  return {
    // Hide more and more from the bottom, until only the row's height is left.
    clipBottom: Math.max(cardHeight - rowHeight, 0) * (1 - remaining),
    // Fade out faster than it shrinks (squared), so the card's big text and the
    // row's text underneath are seen together only briefly.
    opacity: remaining * remaining,
  }
}

/**
 * Svelte out-transition for the main card when another departure is selected:
 * the card shrinks to row size and fades out, on top of the row that replaces
 * it. It uses the same duration and easing as scrollStep, so it collapses
 * exactly as fast as the entries around it move, and never overlaps them.
 * The card's place must be shared with the row (see .item in DepartureList.svelte).
 */
export function collapseCard(node: Element, options: { duration?: number } = {}): TransitionConfig {
  const cardHeight = node.getBoundingClientRect().height
  // rem -> px: 1rem is the root element's font size.
  const remPixels = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const rowHeight = ROW_HEIGHT_REM * remPixels
  return {
    duration: options.duration ?? SCROLL_MS,
    easing: quadOut,
    // For an out-transition Svelte counts t down from 1 to 0, eased the same way
    // as scrollStep's `u`, so both stay in step.
    css: (t) => {
      const frame = collapseFrame(cardHeight, rowHeight, t)
      return (
        // A negative bottom margin as tall as the card: it takes no space, so the
        // list's layout already is the final one while it collapses.
        `margin-bottom: -${cardHeight}px;` +
        // A transform puts it in its own layer, drawn on top of the row.
        'transform: translateZ(0);' +
        `clip-path: inset(0 0 ${frame.clipBottom}px 0 round ${CARD_RADIUS});` +
        `opacity: ${frame.opacity};`
      )
    },
  }
}

