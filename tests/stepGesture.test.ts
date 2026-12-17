import { describe, expect, it } from 'vitest'
import {
  anchorAfterStep,
  clampIndex,
  RESISTANCE,
  resistanceOffset,
  STEP_PIXELS,
  stepFromAnchor,
} from '../src/lib/stepGesture'

describe('stepFromAnchor', () => {
  it('steps to a later departure when the finger has moved a whole step up', () => {
    expect(stepFromAnchor(-STEP_PIXELS)).toBe(1)
    expect(stepFromAnchor(-(STEP_PIXELS + 30))).toBe(1)
  })

  it('steps to an earlier departure when the finger has moved a whole step down', () => {
    expect(stepFromAnchor(STEP_PIXELS)).toBe(-1)
  })

  it('does not step before a whole step', () => {
    expect(stepFromAnchor(-(STEP_PIXELS - 1))).toBe(0)
    expect(stepFromAnchor(STEP_PIXELS - 1)).toBe(0)
    expect(stepFromAnchor(0)).toBe(0)
  })
})

describe('stepping through a drag', () => {
  /** Plays a drag (finger positions in order) and returns the steps taken, like DepartureList does. */
  function steps(positions: number[]): number[] {
    let anchor = positions[0]
    const taken: number[] = []
    for (const y of positions.slice(1)) {
      let direction = stepFromAnchor(y - anchor)
      while (direction !== 0) {
        taken.push(direction)
        anchor = anchorAfterStep(anchor, direction)
        direction = stepFromAnchor(y - anchor)
      }
    }
    return taken
  }

  it('does not undo a step when the finger wobbles back a little', () => {
    // Up just past one step, then back down 20 px (e.g. while lifting the finger).
    expect(steps([500, 500 - STEP_PIXELS - 2, 500 - STEP_PIXELS + 18])).toEqual([1])
  })

  it('goes back only after a whole step the other way', () => {
    const up = 500 - STEP_PIXELS
    expect(steps([500, up, up + STEP_PIXELS - 1])).toEqual([1])
    expect(steps([500, up, up + STEP_PIXELS])).toEqual([1, -1])
  })

  it('takes one step per departure in a fast drag', () => {
    expect(steps([500, 500 - 3 * STEP_PIXELS - 10])).toEqual([1, 1, 1])
  })
})

describe('resistanceOffset', () => {
  it('follows only part of the finger movement', () => {
    expect(resistanceOffset(-40)).toBe(-40 * RESISTANCE)
    expect(resistanceOffset(40)).toBe(40 * RESISTANCE)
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
