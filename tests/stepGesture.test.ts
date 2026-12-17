import { describe, expect, it } from 'vitest'
import {
  clampIndex,
  dragSteps,
  FLICK_FIRST_DELAY_MS,
  flickDelays,
  flickSteps,
  MAX_FLICK_STEPS,
  releaseSpeed,
  RESISTANCE,
  resistanceOffset,
  STEP_PIXELS,
} from '../src/lib/stepGesture'

describe('dragSteps', () => {
  it('moves to later departures when the finger moves up', () => {
    expect(dragSteps(-STEP_PIXELS)).toBe(1)
    expect(dragSteps(-3 * STEP_PIXELS - 10)).toBe(3)
  })

  it('moves to earlier departures when the finger moves down', () => {
    expect(dragSteps(2 * STEP_PIXELS)).toBe(-2)
  })

  it('does not move until a whole step has been dragged', () => {
    expect(dragSteps(-(STEP_PIXELS - 1))).toBe(0)
    expect(dragSteps(STEP_PIXELS - 1)).toBe(0)
  })
})

describe('resistanceOffset', () => {
  it('follows only part of the finger movement before the first step', () => {
    expect(resistanceOffset(-40, 0)).toBe(-40 * RESISTANCE)
  })

  it('starts again from zero after each step', () => {
    // Dragged up one whole step plus 20 px: only the 20 px pull the list.
    expect(resistanceOffset(-(STEP_PIXELS + 20), 1)).toBe(-20 * RESISTANCE)
  })

  it('works the same way downwards', () => {
    expect(resistanceOffset(STEP_PIXELS + 20, -1)).toBe(20 * RESISTANCE)
  })
})

describe('flickSteps', () => {
  it('ignores an ordinary release, so only a deliberate swipe flicks', () => {
    expect(flickSteps(-0.2)).toBe(0)
    expect(flickSteps(-0.9)).toBe(0)
  })

  it('moves further for a faster flick, in the direction of the finger', () => {
    expect(flickSteps(-1)).toBe(1) // finger up: later
    expect(flickSteps(-2)).toBe(2)
    expect(flickSteps(2)).toBe(-2) // finger down: earlier
  })

  it(`never moves more than ${MAX_FLICK_STEPS} steps`, () => {
    expect(flickSteps(-50)).toBe(MAX_FLICK_STEPS)
  })
})

describe('flickDelays', () => {
  it('gives one pause per step, each longer than the last', () => {
    const delays = flickDelays(4)
    expect(delays).toHaveLength(4)
    expect(delays[0]).toBe(FLICK_FIRST_DELAY_MS)
    expect(delays[1]).toBeGreaterThan(delays[0])
    expect(delays[3]).toBeGreaterThan(delays[2])
  })

  it('works for flicks towards earlier departures (negative steps)', () => {
    expect(flickDelays(-3)).toHaveLength(3)
  })

  it('keeps a full flick under about 1.5 seconds', () => {
    const total = flickDelays(MAX_FLICK_STEPS).reduce((sum, delay) => sum + delay, 0)
    expect(total).toBeLessThan(1500)
  })
})

describe('releaseSpeed', () => {
  it('measures the speed over the last 100 ms', () => {
    const samples = [
      { y: 500, time: 0 }, // too old to count
      { y: 400, time: 150 },
      { y: 300, time: 200 },
      { y: 200, time: 250 },
    ]
    // From y 400 at 150 ms to y 200 at 250 ms: 200 px up in 100 ms.
    expect(releaseSpeed(samples)).toBe(-2)
  })

  it('is 0 with too few samples', () => {
    expect(releaseSpeed([{ y: 0, time: 0 }])).toBe(0)
  })
})

describe('clampIndex', () => {
  it('keeps the index inside the list', () => {
    expect(clampIndex(-1, 5)).toBe(0)
    expect(clampIndex(7, 5)).toBe(4)
    expect(clampIndex(2, 5)).toBe(2)
    expect(clampIndex(3, 0)).toBe(0)
  })
})
