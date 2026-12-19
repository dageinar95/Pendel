// The animation for moving between departures: every entry slides from where
// it was to where it is now, so the list visibly scrolls. Used with Svelte's
// `animate:` directive, which calls it with each entry's old and new position.
//
// The entry that becomes the main card grows from row size to card size while
// it moves, by revealing it from the top down (clip-path). Without this it
// would appear at full size at once and cover the rows below it while sliding,
// which looked like the cards melting into each other.
import type { AnimationConfig } from 'svelte/animate'
import { quadOut } from 'svelte/easing'

/** How long one step takes, in milliseconds: slow enough to see the list scroll. */
export const SCROLL_MS = 450
/** Corner rounding of the main card, so the growing card keeps round corners. */
const CARD_RADIUS = '1.25rem'
/** Height of a row (TripRow.svelte), which a main card that is left shrinks into. */
export const ROW_HEIGHT_REM = 4.5
/**
 * How long the main card that is left takes to shrink into its row. A little
 * slower than the scroll itself, so the collapse is easy to follow.
 */
export const COLLAPSE_MS = 550

/**
 * How much the content of a main card that is left shrinks: as much as its
 * height shrinks (card height -> row height), so the shrinking content always
 * fits the shrinking card. Never above 1 (a card is never smaller than a row).
 */
export function collapseScale(cardHeight: number, rowHeight: number): number {
  if (cardHeight <= 0) {
    return 1
  }
  return Math.min(rowHeight / cardHeight, 1)
}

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

