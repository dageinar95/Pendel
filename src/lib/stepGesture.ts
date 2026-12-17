// The numbers behind scrolling through departures one step at a time.
// Dragging moves one departure per STEP_PIXELS of finger movement; a flick
// keeps going a few more steps, slowing down, with a short pause between them.
// Tune the constants here to make scrolling faster or slower.

/** Finger movement (in CSS pixels) that moves the selection one departure. */
export const STEP_PIXELS = 56
/** Movement before a touch counts as a drag rather than a tap. */
export const DRAG_THRESHOLD_PIXELS = 8
/** Slowest release speed (pixels per millisecond) that counts as a flick. */
export const MIN_FLICK_SPEED = 0.4
/** Extra steps per unit of release speed: a fast flick of ~2 px/ms gives about 6 steps. */
export const FLICK_STEPS_PER_SPEED = 3
/** A flick never moves more than this many extra steps, so it never races away. */
export const MAX_FLICK_STEPS = 10
/** Pause before the first extra step of a flick, in milliseconds. */
export const FLICK_FIRST_DELAY_MS = 45
/** Each pause is this much longer than the one before, so the flick slows down. */
export const FLICK_SLOWDOWN = 1.2
/** Mouse wheel / trackpad scrolling (desktop): this much scroll moves one step. */
export const WHEEL_STEP_PIXELS = 80

/**
 * How many departures a drag has moved so far. Moving the finger up (negative
 * dy, like scrolling a list down) gives a positive number: later departures.
 * Math.trunc drops the part of a step not yet completed, towards zero.
 */
export function dragSteps(totalDy: number): number {
  const steps = Math.trunc(-totalDy / STEP_PIXELS)
  // JavaScript has a "negative zero" (-0), e.g. Math.trunc(-0.5). Return a plain 0 instead.
  return steps === 0 ? 0 : steps
}

/**
 * How many extra steps a flick moves, from the finger's speed when released
 * (pixels per millisecond, negative = moving up). Positive means later departures.
 */
export function flickSteps(releaseSpeed: number): number {
  const speed = Math.abs(releaseSpeed)
  if (speed < MIN_FLICK_SPEED) {
    return 0
  }
  const steps = Math.min(Math.round(speed * FLICK_STEPS_PER_SPEED), MAX_FLICK_STEPS)
  // Finger moving up (negative speed) means later departures (positive steps).
  return releaseSpeed < 0 ? steps : -steps
}

/** The pauses (milliseconds) before each extra step of a flick, getting longer. */
export function flickDelays(stepCount: number): number[] {
  const delays: number[] = []
  let delay = FLICK_FIRST_DELAY_MS
  for (let step = 0; step < Math.abs(stepCount); step++) {
    delays.push(Math.round(delay))
    delay = delay * FLICK_SLOWDOWN
  }
  return delays
}

/** A position on the finger's path, used to measure its speed. */
export interface PointerSample {
  y: number
  /** Milliseconds, e.g. from event.timeStamp. */
  time: number
}

/** How far back samples count when measuring the release speed. */
const SPEED_SAMPLE_MS = 100

/**
 * The finger's speed (pixels per millisecond) over its last ~100 ms, from
 * samples oldest first. 0 when there is too little to measure.
 */
export function releaseSpeed(samples: PointerSample[]): number {
  if (samples.length < 2) {
    return 0
  }
  const last = samples[samples.length - 1]
  // The oldest sample that is still within the time span.
  const first = samples.find((sample) => last.time - sample.time <= SPEED_SAMPLE_MS) ?? last
  const elapsed = last.time - first.time
  return elapsed > 0 ? (last.y - first.y) / elapsed : 0
}

/** Keeps an index within a list of `count` items (0 when the list is empty). */
export function clampIndex(index: number, count: number): number {
  return Math.min(Math.max(index, 0), Math.max(count - 1, 0))
}
