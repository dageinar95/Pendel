// The animation for moving between departures: every entry slides from where
// it was to where it is now, so the list visibly scrolls. Used with Svelte's
// `animate:` directive, which calls it with each entry's old and new position.
//
// The entry that becomes the main card grows from row size to card size while
// it moves, by revealing it from the top down (clip-path). Without this it
// would appear at full size at once and cover the rows below it while sliding,
// which looked like the cards melting into each other.
import type { AnimationConfig } from 'svelte/animate'
import { cubicOut } from 'svelte/easing'
import type { TransitionConfig } from 'svelte/transition'

/** How long one step takes, in milliseconds: slow enough to see the list scroll. */
export const SCROLL_MS = 350
/** Corner rounding of the main card, so the growing card keeps round corners. */
const CARD_RADIUS = '1.25rem'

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
    easing: cubicOut, // starts quickly and settles gently, like a scrolled list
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
 * Svelte transition for an entry that comes into or leaves the list at the top:
 * it slides by its own height (down into view, or up out of view) while fading,
 * so it moves along with the scroll instead of fading in place.
 */
export function scrollAtTop(node: Element, options: { duration?: number } = {}): TransitionConfig {
  const height = node.getBoundingClientRect().height
  return {
    duration: options.duration ?? SCROLL_MS,
    easing: cubicOut,
    // For an entry coming in, t goes 0 -> 1; for one leaving, 1 -> 0. u = 1 - t.
    css: (t, u) => `transform: translateY(${-height * u}px); opacity: ${t};`,
  }
}
