// The numbers behind scrolling through departures one step at a time.
//
// A step happens when the finger has moved STEP_PIXELS from where the last
// step happened (the "anchor"), in either direction. Measuring from the last
// step, not from where the drag started, means a small wobble right after a
// step can't undo it: going back takes a full step the other way. Until a step
// is reached, the list follows the finger only a little (it "resists").
// Letting go never adds steps (no flick), so you always get exactly the steps
// you dragged. Tune the constants here to make scrolling faster or slower.

/** Finger movement (in CSS pixels) that moves the selection one departure. About 2.1 cm on an iPhone. */
export const STEP_PIXELS = 120
/** How much of the finger's movement the list follows between steps: 0.25 = at most ~30 px, so it feels slightly held back. */
export const RESISTANCE = 0.25
/** Movement before a touch counts as a drag rather than a tap. */
export const DRAG_THRESHOLD_PIXELS = 8
/** Mouse wheel / trackpad scrolling (desktop): this much scroll moves one step. */
export const WHEEL_STEP_PIXELS = 80

/**
 * Whether the finger has gone far enough from the anchor for a step, and which
 * way: +1 = a later departure (finger moved up, like scrolling a list down),
 * -1 = an earlier one (finger moved down), 0 = not yet.
 * `dyFromAnchor` is the finger's position minus the anchor's (negative = above it).
 */
export function stepFromAnchor(dyFromAnchor: number): number {
  if (dyFromAnchor <= -STEP_PIXELS) {
    return 1
  }
  if (dyFromAnchor >= STEP_PIXELS) {
    return -1
  }
  return 0
}

/**
 * Where the anchor moves after a step in `direction` (+1 or -1): exactly one
 * step towards the finger. (Not all the way to the finger: during a fast drag
 * the rest counts towards the next step.)
 */
export function anchorAfterStep(anchorY: number, direction: number): number {
  return anchorY - direction * STEP_PIXELS
}

/**
 * How far (CSS pixels) to shift the list while dragging between steps, so it
 * follows the finger a little and feels held back.
 */
export function resistanceOffset(dyFromAnchor: number): number {
  return dyFromAnchor * RESISTANCE
}

/** Keeps an index within a list of `count` items (0 when the list is empty). */
export function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(index, 0), Math.max(count - 1, 0))
}
