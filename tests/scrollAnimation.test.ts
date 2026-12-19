import { describe, expect, it } from 'vitest'
import { collapseFrame, scrollFrame } from '../src/lib/scrollAnimation'

describe('scrollFrame', () => {
  it('starts at the old position and ends at the new one', () => {
    // An entry that was 72 px further down (dy = 72) slides up into place.
    expect(scrollFrame(72, 0, 1).offsetY).toBe(72) // start: remaining = 1
    expect(scrollFrame(72, 0, 0.5).offsetY).toBe(36)
    expect(scrollFrame(72, 0, 0).offsetY).toBe(0) // end
  })

  it('unfolds an entry that grew, revealing it gradually', () => {
    // A row (64 px) becoming the main card (300 px): 236 px hidden at the start.
    expect(scrollFrame(72, 236, 1).clipBottom).toBe(236)
    expect(scrollFrame(72, 236, 0.25).clipBottom).toBe(59)
    expect(scrollFrame(72, 236, 0).clipBottom).toBe(0)
  })

  it('hides nothing for an entry that did not grow', () => {
    expect(scrollFrame(-72, 0, 0.5).clipBottom).toBe(0)
  })
})

describe('collapseFrame', () => {
  it('shrinks a card to row size, hiding more from the bottom as it goes', () => {
    // A 300 px card collapsing into a 72 px row: 228 px hidden at the end.
    expect(collapseFrame(300, 72, 1).clipBottom).toBe(0) // start: remaining = 1
    expect(collapseFrame(300, 72, 0.5).clipBottom).toBe(114)
    expect(collapseFrame(300, 72, 0).clipBottom).toBe(228) // end
  })

  it('fades out faster than it shrinks', () => {
    expect(collapseFrame(300, 72, 1).opacity).toBe(1)
    expect(collapseFrame(300, 72, 0.5).opacity).toBe(0.25)
    expect(collapseFrame(300, 72, 0).opacity).toBe(0)
  })

  it('hides nothing if the card is no taller than a row', () => {
    expect(collapseFrame(60, 72, 0).clipBottom).toBe(0)
  })
})
